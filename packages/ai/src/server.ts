import { db } from "@qubo/db/client";
import { aiSettings, aiUsage } from "@qubo/db/schema";
import { openSecret } from "@qubo/db/seal";
import { access } from "@qubo/portal-client";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { and, eq, gte, sql } from "drizzle-orm";
import { AI_LIMITS, estimateTokens, featureSupport, monthStart, overBudget, PROVIDERS, providerById, type AiFeature, type ChatTurn } from "./index";
import { AiError, maskKeys, providerError } from "./errors";
import { buildRequest, embeddedError, readAnswer, streamReader, withoutRefused, type CompleteOptions, type Completion, type Endpoint } from "./wire";

export * from "./index";
export { runTools, type ToolAnswer, type ToolRun, type ToolRunOptions } from "./tools";
export { AiError, type AiErrorCode } from "./errors";
export type { CompleteOptions, Completion, Endpoint } from "./wire";
export { openSecret, sealSecret } from "@qubo/db/seal";

// ------------------------------------------------------------ providers ---

const PROVIDER_HOSTS = new Set(PROVIDERS.flatMap((p) => (p.baseUrl ? [new URL(p.baseUrl).origin] : [])));

const PRIVATE = [/^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^169\.254\./, /^0\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^::1$/, /^f[cd]/i, /^fe80/i, /^::ffff:(127|10|192\.168|169\.254)\./i];

/**
 * Custom endpoints are a server-side fetch to a URL an org admin typed. Fine on a
 * self-hosted box (Ollama on localhost is the point); on shared hosting set
 * AI_PRIVATE_URLS=deny so tenants can't reach internal services.
 */
export async function assertAllowedUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new AiError("The server address isn't a valid URL.", "address_invalid");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new AiError("The server address must start with http:// or https://.", "address_invalid");
  if (process.env.AI_PRIVATE_URLS?.trim().toLowerCase() !== "deny") return;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const ips = isIP(host) ? [host] : await lookup(host, { all: true }).then((r) => r.map((a) => a.address)).catch(() => []);
  if (!ips.length || host === "localhost" || ips.some((ip) => PRIVATE.some((re) => re.test(ip))))
    throw new AiError("This instance only allows AI servers on the public internet.", "address_private");
}

const isAbort = (e: unknown) => e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");

/** fetch and the stream reader fail with their own words, which can quote a header. */
function connectionError(e: unknown, what: string, ep: Endpoint) {
  if (isAbort(e)) return new AiError("The AI provider took too long to answer.", "timeout");
  const cause = e instanceof Error && e.cause instanceof Error ? `${e.message} (${e.cause.message})` : e instanceof Error ? e.message : String(e);
  const detail = maskKeys(cause, ep.apiKey);
  return new AiError(`${what}: ${detail}`, "network", detail);
}

/** POSTs one chat request in the provider's wire format; throws AiError unless it answered 2xx. */
async function send(ep: Endpoint, turns: ChatTurn[], opts: CompleteOptions, stream: boolean): Promise<Response> {
  const signal = opts.signal ?? AbortSignal.timeout(AI_LIMITS.requestTimeoutMs);
  if (!PROVIDER_HOSTS.has(new URL(ep.baseUrl).origin)) await assertAllowedUrl(ep.baseUrl);
  const { url, headers, body } = buildRequest(ep, turns, opts, stream);
  let next: Record<string, unknown> = body;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    let text = "";
    try {
      res = await fetch(url, { method: "POST", signal, headers, body: JSON.stringify(next) });
      if (!res.ok) text = await res.text();
    } catch (e) {
      throw connectionError(e, "Could not reach the AI provider", ep);
    }
    if (res.ok) return res;
    const leaner = attempt < 3 && (res.status === 400 || res.status === 422) ? withoutRefused(next, text) : null;
    if (!leaner) throw providerError(res.status, text || res.statusText, ep.apiKey);
    next = leaner;
  }
}

function throwEmbedded(ep: Endpoint, j: Record<string, any> | null) {
  const error = j && embeddedError(j);
  if (error) throw providerError(200, JSON.stringify(error), ep.apiKey);
}

async function readCompletion(ep: Endpoint, res: Response): Promise<Completion> {
  const j = (await res.json().catch(() => null)) as Record<string, any> | null;
  throwEmbedded(ep, j);
  return readAnswer(ep.kind, j);
}

/** One chat completion. No SDKs: both wire formats are a single POST. */
export async function complete(ep: Endpoint, turns: ChatTurn[], opts: CompleteOptions = {}): Promise<Completion> {
  return readCompletion(ep, await send(ep, turns, opts, false));
}

/** JSON payloads of a Server-Sent Events body, in order. */
async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, any>> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? `${decoder.decode()}\n` : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const data = line.startsWith("data:") ? line.slice(5).trim() : "";
        if (!data || data === "[DONE]") continue;
        try {
          yield JSON.parse(data) as Record<string, any>;
        } catch {}
      }
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/**
 * `complete`, with `onText` called with the whole text so far as it arrives.
 * Servers that ignore `stream` and answer in one piece work too. Usage the
 * provider doesn't report is estimated, so budgets keep counting.
 */
export async function completeStream(ep: Endpoint, turns: ChatTurn[], opts: CompleteOptions, onText: (soFar: string) => void): Promise<Completion> {
  const res = await send(ep, turns, opts, true);
  if (!res.body || !res.headers.get("content-type")?.includes("event-stream")) {
    const out = await readCompletion(ep, res);
    onText(out.text);
    return out;
  }
  const reader = streamReader(ep.kind);
  try {
    for await (const e of sseData(res.body)) {
      throwEmbedded(ep, e);
      if (reader.push(e)) onText(reader.text());
    }
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw connectionError(e, "The AI provider's answer broke off", ep);
  }
  const out = reader.done();
  return {
    ...out,
    inputTokens: out.inputTokens || estimateTokens(turns.map((t) => t.content).join("")),
    outputTokens: out.outputTokens || estimateTokens(out.text + (out.toolCalls ? JSON.stringify(out.toolCalls) : "")),
  };
}

// ------------------------------------------------------- per-org config ---

export type AiSettingsRow = typeof aiSettings.$inferSelect;

/**
 * Plan includes AI and the org is inside the licence. The dev bypass (`QUBO_DEV=1`
 * without `QUBO_COMMERCIAL_LOCKS=1`) counts as entitled, as it does for site limits;
 * the operator bypass does not, because visitors and sweeps have no viewer.
 */
export async function aiEntitled(orgId: string) {
  const a = await access();
  return (a.bypass === "dev" || a.entitlements.features.includes("ai")) && !a.lockedOrgIds.has(orgId);
}

export async function getAiSettings(orgId: string): Promise<AiSettingsRow | null> {
  const [row] = await db.select().from(aiSettings).where(eq(aiSettings.organizationId, orgId)).limit(1);
  return row ?? null;
}

export function endpointFor(row: Pick<AiSettingsRow, "provider" | "model" | "baseUrl" | "apiKeyEnc">): Endpoint {
  const p = providerById(row.provider);
  if (!p) throw new AiError(`Unknown AI provider "${row.provider}".`, "not_configured");
  const baseUrl = p.baseUrl ?? row.baseUrl;
  if (!baseUrl) throw new AiError("This provider needs a server address.", "address_missing");
  const apiKey = row.apiKeyEnc ? openSecret(row.apiKeyEnc) : null;
  if (row.apiKeyEnc && apiKey === null) throw new AiError("The saved API key can't be read anymore (the instance secret changed). Enter it again.", "key_unreadable");
  if (p.keyRequired && !apiKey) throw new AiError("No API key saved.", "no_key");
  return { provider: p.id, kind: p.kind, baseUrl, apiKey, model: row.model };
}

export async function usageThisMonth(orgId: string, now = new Date()) {
  const [r] = await db
    .select({
      tokens: sql<number>`coalesce(sum(${aiUsage.inputTokens} + ${aiUsage.outputTokens}), 0)::int`,
      assistantTokens: sql<number>`coalesce(sum(${aiUsage.inputTokens} + ${aiUsage.outputTokens}) filter (where ${aiUsage.feature} = 'assistant'), 0)::int`,
      composerTokens: sql<number>`coalesce(sum(${aiUsage.inputTokens} + ${aiUsage.outputTokens}) filter (where ${aiUsage.feature} = 'composer'), 0)::int`,
      calls: sql<number>`count(*)::int`,
      failed: sql<number>`count(*) filter (where not ${aiUsage.ok})::int`,
    })
    .from(aiUsage)
    .where(and(eq(aiUsage.organizationId, orgId), gte(aiUsage.createdAt, monthStart(now))));
  return { tokens: r?.tokens ?? 0, assistantTokens: r?.assistantTokens ?? 0, composerTokens: r?.composerTokens ?? 0, calls: r?.calls ?? 0, failed: r?.failed ?? 0 };
}

export type AiReady = { settings: AiSettingsRow; endpoint: Endpoint };

/** Everything that must hold before a model call; throws AiError with a reason the UI can show. */
/** `manual`: a person asked for this one call, so the automatic-feature toggles don't apply. */
export async function requireAi(orgId: string, feature: AiFeature, opts: { manual?: boolean } = {}): Promise<AiReady> {
  if (!(await aiEntitled(orgId))) throw new AiError("AI is part of the Starter plan and up.", "not_entitled");
  const settings = await getAiSettings(orgId);
  if (!settings) throw new AiError("AI isn't set up for this organisation yet.", "not_configured");
  if (feature === "triage" && !settings.triage && !opts.manual) throw new AiError("Triage is turned off.", "disabled");
  if (feature === "draft" && !settings.drafts) throw new AiError("Drafts are turned off.", "disabled");
  if ((settings.monthlyTokens !== null || feature === "assistant" || feature === "composer") && feature !== "test" && overBudget(feature, await usageThisMonth(orgId), settings.monthlyTokens))
    throw new AiError("This month's AI token budget is used up.", "budget");
  if (feature !== "test" && featureSupport(settings.provider, settings.model, feature) === false) throw new AiError("The chosen AI model can't serve this feature.", "unsupported");
  return { settings, endpoint: endpointFor(settings) };
}

/** complete() plus a usage row, success or not. With `onText` the reply streams. */
export async function run(
  ready: { settings: Pick<AiSettingsRow, "provider">; endpoint: Endpoint },
  ctx: { orgId: string; siteId?: string | null; feature: AiFeature },
  turns: ChatTurn[],
  opts: CompleteOptions = {},
  onText?: (soFar: string) => void,
): Promise<Completion> {
  const base = { organizationId: ctx.orgId, siteId: ctx.siteId ?? null, feature: ctx.feature, provider: ready.settings.provider, model: ready.endpoint.model };
  let seen = "";
  try {
    const out = onText
      ? await completeStream(ready.endpoint, turns, opts, (t) => {
          seen = t;
          onText(t);
        })
      : await complete(ready.endpoint, turns, opts);
    await db.insert(aiUsage).values({ ...base, inputTokens: out.inputTokens, outputTokens: out.outputTokens, ok: true });
    return out;
  } catch (e) {
    // A reply cut short half-way was still billed.
    const billed = seen ? { inputTokens: estimateTokens(turns.map((t) => t.content).join("")), outputTokens: estimateTokens(seen) } : {};
    await db.insert(aiUsage).values({ ...base, ...billed, ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "failed" }).catch(() => {});
    throw e;
  }
}
