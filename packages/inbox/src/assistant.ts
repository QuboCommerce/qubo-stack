/**
 * The visitor assistant: answers chat messages from the site's knowledge entries
 * and hands the conversation to a person when it can't. Runs in the API process;
 * the visitor sees the reply grow through ephemeral events, then as a stored `ai`
 * message. Staff replying (from any process) silences it, see `reply`.
 */
import { randomUUID } from "node:crypto";
import { AI_LIMITS, assistantPrompt, assistantSettings, handsOver, leavesContact, localeText, parseAssistantReply, pickKnowledge, visibleReply, type AssistantSettings, type HandoverReason, type PromptMessage } from "@qubo/ai";
import { AiError, aiEntitled, endpointFor, getAiSettings, requireAi, run, type AiReady } from "@qubo/ai/server";
import { db, sql as pg } from "@qubo/db/client";
import { conversation, knowledgeEntry, message, site, siteSettings, type ConversationAssistant } from "@qubo/db/schema";
import { publish } from "@qubo/realtime/server";
import { and, asc, count, desc, eq, gt } from "drizzle-orm";

export { leavesContact };

const RELAY_MS = 80;
const REPLY_TOKENS = 1200;

export type PartialReply = { conversationId: string; messageId: string; text: string | null };

/** Replies being written, so a stream that connects half-way can catch up. */
const writing = new Map<string, { messageId: string; text: string; abort: AbortController }>();
export function partialOf(conversationId: string): PartialReply | null {
  const w = writing.get(conversationId);
  return w ? { conversationId, messageId: w.messageId, text: w.text } : null;
}

async function loadSite(siteId: string) {
  const [row] = await db
    .select({ name: site.name, orgId: site.organizationId, locale: site.locale, assistant: siteSettings.assistant })
    .from(site)
    .leftJoin(siteSettings, eq(siteSettings.siteId, site.id))
    .where(eq(site.id, siteId))
    .limit(1);
  return row ? { ...row, settings: assistantSettings(row.assistant) } : null;
}
type AssistantSite = NonNullable<Awaited<ReturnType<typeof loadSite>>>;

export type AssistantReadiness = "ready" | "not_entitled" | "not_configured";

/** Whether the organisation could run the assistant at all: plan plus a usable provider. */
export async function assistantReadiness(orgId: string): Promise<AssistantReadiness> {
  if (!(await aiEntitled(orgId))) return "not_entitled";
  const row = await getAiSettings(orgId);
  if (!row) return "not_configured";
  try {
    endpointFor(row);
    return "ready";
  } catch {
    return "not_configured";
  }
}

export type PublicAssistant = { name: string; greeting: string | null; disclaimer: string | null; onRequest: boolean };

/** What the storefront needs to show the assistant; null = plain live chat. */
export async function publicAssistant(orgId: string, raw: AssistantSettings | null | undefined, locale: string, primary: string): Promise<PublicAssistant | null> {
  if (!raw?.enabled || (await assistantReadiness(orgId)) !== "ready") return null;
  const s = assistantSettings(raw);
  return { name: s.name, greeting: localeText(s.greeting, locale, primary), disclaimer: localeText(s.disclaimers, locale, primary), onRequest: s.handover.onRequest };
}

const updated = (siteId: string, conversationId: string, handover?: true) =>
  publish(pg, { type: "conversation.updated", siteId, payload: { conversationId, handover } }).catch((e) => console.error("[assistant] event publish failed", e));

/** Everything the model sees for one question. */
async function promptFor(s: AssistantSite, siteId: string, messages: PromptMessage[], locale: string, waiting: boolean) {
  const entries = await db
    .select({ title: knowledgeEntry.title, body: knowledgeEntry.body, locale: knowledgeEntry.locale, source: knowledgeEntry.source, sourceRef: knowledgeEntry.sourceRef })
    .from(knowledgeEntry)
    .where(and(eq(knowledgeEntry.siteId, siteId), eq(knowledgeEntry.enabled, true)))
    .orderBy(asc(knowledgeEntry.title));
  const question = messages
    .filter((m) => m.from === "customer")
    .slice(-3)
    .map((m) => m.body)
    .join("\n");
  const knowledge = pickKnowledge(entries, question, locale);
  return { knowledge, turns: assistantPrompt({ siteName: s.name, name: s.settings.name, persona: s.settings.persona, hours: s.settings.hours, locale, knowledge, messages, waiting }) };
}

async function history(conversationId: string): Promise<PromptMessage[]> {
  const rows = await db
    .select({ from: message.authorType, name: message.authorName, body: message.body, attachments: message.attachments })
    .from(message)
    .where(and(eq(message.conversationId, conversationId), eq(message.internal, false)))
    .orderBy(desc(message.createdAt))
    .limit(AI_LIMITS.historyMessages);
  return rows.reverse().map((m) => ({ from: m.from, name: m.name, body: m.body || (m.attachments.length ? `(sent a file: ${m.attachments.map((a) => a.name).join(", ")})` : "") }));
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function lockConversation(tx: Tx, conversationId: string) {
  const [c] = await tx.select({ assistant: conversation.assistant, priority: conversation.priority }).from(conversation).where(eq(conversation.id, conversationId)).for("update");
  return c ?? null;
}

/** Columns that flag a conversation for a person. A visitor asking outright outranks an earlier reason; the wait keeps its start. */
function flagged(c: { assistant: ConversationAssistant | null; priority: "low" | "normal" | "high" | "urgent" }, reason: HandoverReason, note: string | null) {
  const old = c.assistant?.handover ?? null;
  const handover = old && reason !== "requested" ? old : { reason, note: note?.slice(0, 200) || null, at: old?.at ?? new Date().toISOString() };
  const priority = c.priority === "low" || c.priority === "normal" ? ("high" as const) : c.priority;
  return { assistant: { ...c.assistant, active: c.assistant?.active ?? true, handover }, unread: true, priority };
}

async function flag(siteId: string, conversationId: string, reason: HandoverReason, note: string | null) {
  const flaggedNow = await db.transaction(async (tx) => {
    const c = await lockConversation(tx, conversationId);
    if (!c?.assistant?.active) return false;
    await tx.update(conversation).set(flagged(c, reason, note)).where(eq(conversation.id, conversationId));
    return true;
  });
  await updated(siteId, conversationId, flaggedNow || undefined);
}

/** Switches the assistant on for a chat it hasn't met, unless a person is already on it. Returns null when it must stay silent. */
async function activate(conversationId: string): Promise<ConversationAssistant | null> {
  return db.transaction(async (tx) => {
    const c = await lockConversation(tx, conversationId);
    if (!c) return null;
    if (c.assistant) return c.assistant.active ? c.assistant : null;
    const [staff] = await tx
      .select({ id: message.id })
      .from(message)
      .where(and(eq(message.conversationId, conversationId), eq(message.authorType, "staff"), eq(message.internal, false)))
      .limit(1);
    if (staff) return null;
    const assistant: ConversationAssistant = { active: true, handover: null };
    await tx.update(conversation).set({ assistant }).where(eq(conversation.id, conversationId));
    return assistant;
  });
}

export type ChatQuestion = {
  siteId: string;
  conversationId: string;
  /** The visitor message being answered. */
  message: { id: string; body: string; createdAt: string };
  locale: string | null;
  /** They pressed "Talk to a person". */
  person: boolean;
  /** They left contact details with this message. */
  contact: boolean;
};

/**
 * Answers one visitor message. Never throws: every failure ends in a flagged
 * conversation. A newer message in the same chat aborts the reply in progress
 * and is answered together with the earlier one.
 */
export async function answerChat(q: ChatQuestion, relay: (p: PartialReply) => void): Promise<void> {
  const { siteId, conversationId } = q;
  const s = await loadSite(siteId);
  if (!s?.settings.enabled) return;
  const rules = s.settings.handover;
  const failed = (e: unknown) => console.error("[assistant] no answer for", conversationId, e instanceof Error ? e.message : e);

  let ready: AiReady;
  let state: ConversationAssistant | null;
  try {
    if ((await assistantReadiness(s.orgId)) !== "ready") return;
    state = await activate(conversationId);
    if (!state) return;
    writing.get(conversationId)?.abort.abort();
    if (q.person && rules.onRequest) return await flag(siteId, conversationId, "requested", null);
    if (q.contact && rules.onContact) await flag(siteId, conversationId, "contact", q.message.body);
    const [answers] = await db
      .select({ n: count() })
      .from(message)
      .where(and(eq(message.conversationId, conversationId), eq(message.authorType, "ai"), state.since ? gt(message.createdAt, new Date(state.since)) : undefined));
    if ((answers?.n ?? 0) >= s.settings.maxTurns) return await flag(siteId, conversationId, "limit", null);
    ready = await requireAi(s.orgId, "assistant");
  } catch (e) {
    failed(e);
    return flag(siteId, conversationId, e instanceof AiError && e.code === "budget" ? "limit" : "error", null).catch(failed);
  }

  const messageId = randomUUID();
  const abort = new AbortController();
  const mine = { messageId, text: "", abort };
  writing.get(conversationId)?.abort.abort();
  writing.set(conversationId, mine);
  const show = (text: string | null) => relay({ conversationId, messageId, text });
  show("");
  let shownAt = 0;
  let stored = false;
  try {
    const { turns } = await promptFor(s, siteId, await history(conversationId), q.locale ?? s.locale, Boolean(state.handover) || q.contact);
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(AI_LIMITS.requestTimeoutMs)]);
    const out = await run(ready, { orgId: s.orgId, siteId, feature: "assistant" }, turns, { signal, maxTokens: REPLY_TOKENS, temperature: 0.2 }, (soFar) => {
      if (abort.signal.aborted) return;
      mine.text = visibleReply(soFar);
      if (Date.now() - shownAt < RELAY_MS) return;
      shownAt = Date.now();
      show(mine.text);
    });
    if (abort.signal.aborted) return;
    const reply = parseAssistantReply(out.text);
    if (!reply.text && !reply.handover) throw new AiError("The model returned an empty answer.", "bad_output");
    const handover = reply.handover && handsOver(reply.handover, rules) ? reply.handover : null;
    stored = await store(q, { id: messageId, name: s.settings.name, text: reply.text, handover });
    if (stored && reply.text) await publish(pg, { type: "conversation.message", siteId, payload: { conversationId, messageId } });
    if (handover) await updated(siteId, conversationId, stored || undefined);
  } catch (e) {
    if (abort.signal.aborted) return;
    failed(e);
    if (!stored) await flag(siteId, conversationId, "error", null).catch(failed);
  } finally {
    if (writing.get(conversationId) === mine) writing.delete(conversationId);
    // The stored message replaces the partial by id; everything else has to take it away.
    if (!stored || !mine.text) show(null);
  }
}

/** Saves the reply unless a person stepped in while it was being written. */
async function store(q: ChatQuestion, r: { id: string; name: string; text: string; handover: HandoverReason | null }): Promise<boolean> {
  return db.transaction(async (tx) => {
    const c = await lockConversation(tx, q.conversationId);
    if (!c?.assistant?.active) return false;
    const [staff] = await tx
      .select({ id: message.id })
      .from(message)
      .where(and(eq(message.conversationId, q.conversationId), eq(message.authorType, "staff"), eq(message.internal, false), gt(message.createdAt, new Date(q.message.createdAt))))
      .limit(1);
    if (staff) {
      await tx.update(conversation).set({ assistant: { active: false, handover: null } }).where(eq(conversation.id, q.conversationId));
      return false;
    }
    const now = new Date();
    if (r.text) await tx.insert(message).values({ id: r.id, conversationId: q.conversationId, authorType: "ai", authorName: r.name, body: r.text });
    await tx
      .update(conversation)
      .set({ ...(r.text ? { lastMessageAt: now } : {}), updatedAt: now, ...(r.handover ? flagged(c, r.handover, q.message.body) : {}) })
      .where(eq(conversation.id, q.conversationId));
    return true;
  });
}

/** Staff switch per conversation. On again = the wait for a person is over and its answer count restarts. */
export async function setChatAssistant(siteId: string, conversationId: string, active: boolean): Promise<boolean> {
  const done = await db.transaction(async (tx) => {
    const c = await lockConversation(tx, conversationId);
    if (!c) return false;
    const assistant: ConversationAssistant = active ? { active, since: new Date().toISOString(), handover: null } : { ...c.assistant, active, handover: c.assistant?.handover ?? null };
    const rows = await tx
      .update(conversation)
      .set({ assistant, updatedAt: new Date() })
      .where(and(eq(conversation.id, conversationId), eq(conversation.siteId, siteId), eq(conversation.channel, "chat")))
      .returning({ id: conversation.id });
    return rows.length > 0;
  });
  if (done) await updated(siteId, conversationId);
  return done;
}

export type TestAnswer = { text: string; handover: HandoverReason | null; used: string[] };

/** The settings page's test chat: same prompt and knowledge as visitors get, nothing stored. Works while the assistant is off. */
export async function testAnswer(siteId: string, messages: PromptMessage[], locale: string | null): Promise<TestAnswer> {
  const s = await loadSite(siteId);
  if (!s) throw new AiError("Site not found.", "not_configured");
  const ready = await requireAi(s.orgId, "assistant");
  const { knowledge, turns } = await promptFor(s, siteId, messages, locale ?? s.locale, false);
  const out = await run(ready, { orgId: s.orgId, siteId, feature: "assistant" }, turns, { maxTokens: REPLY_TOKENS, temperature: 0.2 });
  const reply = parseAssistantReply(out.text);
  return { ...reply, used: knowledge.map((k) => k.title) };
}
