/** The two wire formats, as pure mapping: request bodies out, answers and stream events in. */
import { AI_LIMITS, providerById, type ChatTurn, type ProviderKind, type ToolCall, type ToolSpec } from "./index";
import { AiError } from "./errors";

/** `provider` picks the request rules; without it the plain format is used. */
export type Endpoint = { provider?: string; kind: ProviderKind; baseUrl: string; apiKey: string | null; model: string };
export type Completion = {
  text: string;
  inputTokens: number;
  outputTokens: number;
  /** Set when the model asked for tools. Append `turn`, then one `tool` turn per call, and call again. */
  toolCalls?: ToolCall[];
  turn?: ChatTurn;
};
export type CompleteOptions = { maxTokens?: number; temperature?: number; json?: boolean; tools?: ToolSpec[]; signal?: AbortSignal };

type Json = Record<string, any>;

const trimSlash = (u: string) => u.replace(/\/+$/, "");

function openAiMessage(t: ChatTurn): unknown {
  if (t.role === "tool") return { role: "tool", tool_call_id: t.toolCallId, content: t.content };
  if (t.raw?.kind === "openai") return t.raw.message;
  if (!t.toolCalls?.length) return { role: t.role, content: t.content };
  return {
    role: t.role,
    content: t.content || null,
    tool_calls: t.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) } })),
  };
}

/** Results of one round of calls go back in a single user message. */
function anthropicMessages(turns: ChatTurn[]): unknown[] {
  const out: { role: string; content: unknown }[] = [];
  let results: unknown[] | null = null;
  for (const t of turns) {
    if (t.role === "system") continue;
    if (t.role === "tool") {
      if (!results) out.push({ role: "user", content: (results = []) });
      results.push({ type: "tool_result", tool_use_id: t.toolCallId, content: t.content, ...(t.isError ? { is_error: true } : {}) });
      continue;
    }
    results = null;
    if (t.raw?.kind === "anthropic") out.push(t.raw.message as { role: string; content: unknown });
    else if (!t.toolCalls?.length) out.push({ role: t.role, content: t.content });
    else
      out.push({
        role: t.role,
        content: [...(t.content ? [{ type: "text", text: t.content }] : []), ...t.toolCalls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.input ?? {} }))],
      });
  }
  return out;
}

export type WireRequest = { url: string; headers: Record<string, string>; body: Json };

export function buildRequest(ep: Endpoint, turns: ChatTurn[], opts: CompleteOptions, stream: boolean): WireRequest {
  const rules = (ep.provider && providerById(ep.provider)?.request) || {};
  const tools = opts.tools?.length ? opts.tools : null;
  const maxTokens = (opts.maxTokens ?? 800) + (rules.reasons ? AI_LIMITS.reasoningTokens : 0);
  const temperature = opts.temperature ?? 0.3;
  const base = { model: ep.model, ...(rules.noTemperature ? {} : { temperature }), ...(stream ? { stream: true } : {}) };
  const headers: Record<string, string> = { "content-type": "application/json" };

  if (ep.kind === "anthropic") {
    return {
      url: `${trimSlash(ep.baseUrl)}/messages`,
      headers: { ...headers, "x-api-key": ep.apiKey ?? "", "anthropic-version": "2023-06-01" },
      body: {
        ...base,
        max_tokens: maxTokens,
        system: turns.filter((t) => t.role === "system").map((t) => t.content).join("\n\n") || undefined,
        messages: anthropicMessages(turns),
        ...(rules.effort ? { output_config: { effort: rules.effort } } : {}),
        ...(tools ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) } : {}),
      },
    };
  }

  const effort = tools && rules.effortWithTools ? rules.effortWithTools : rules.effort;
  if (ep.apiKey) headers.authorization = `Bearer ${ep.apiKey}`;
  return {
    url: `${trimSlash(ep.baseUrl)}/chat/completions`,
    headers,
    body: {
      ...base,
      [rules.maxTokensField ?? "max_tokens"]: maxTokens,
      messages: turns.map(openAiMessage),
      ...(rules.greedyTopP && temperature === 0 ? { top_p: 1 } : {}),
      ...(effort ? { reasoning_effort: effort } : {}),
      ...(opts.json && !rules.noJsonMode ? { response_format: { type: "json_object" } } : {}),
      ...(tools ? { tools: tools.map((t) => ({ type: "function", function: t })) } : {}),
      ...(stream && !rules.noStreamOptions ? { stream_options: { include_usage: true } } : {}),
    },
  };
}

const OPTIONAL: [field: string, named: RegExp][] = [
  ["temperature", /\btemperature\b/i],
  ["top_p", /\btop_p\b/i],
  ["reasoning_effort", /reasoning_?effort/i],
  ["output_config", /output_config|\beffort\b/i],
  ["response_format", /response_format|json_object/i],
  ["stream_options", /stream_options/i],
];

/**
 * Model ids are free text and models differ in what they accept, so a request refused for
 * naming a setting Qubo doesn't depend on goes out again without it. Null = nothing to drop.
 */
export function withoutRefused(body: Json, error: string): Json | null {
  const swap = (from: string, to: string) => {
    const { [from]: limit, ...rest } = body;
    return { ...rest, [to]: limit };
  };
  if (/max_completion_tokens/.test(error)) {
    if ("max_tokens" in body) return swap("max_tokens", "max_completion_tokens");
    if ("max_completion_tokens" in body) return swap("max_completion_tokens", "max_tokens");
  }
  const hit = OPTIONAL.find(([field, named]) => field in body && named.test(error));
  if (!hit) return null;
  const { [hit[0]]: _, ...rest } = body;
  return rest;
}

// -------------------------------------------------------------- answers ---

/** Mistral's reasoning models answer with a list of thinking and text parts. */
const textOf = (content: unknown): string =>
  typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => (p?.type === "text" && typeof p.text === "string" ? p.text : "")).join("") : "";

function parseInput(args: unknown): ToolCall["input"] {
  try {
    const v = typeof args === "string" ? JSON.parse(args || "{}") : (args ?? {});
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

type Outcome = Pick<Completion, "text" | "toolCalls" | "turn">;

function openAiOutcome(text: string, calls: Json[], extra: Json = {}): Outcome {
  if (!calls.length) return { text };
  // Some servers leave the id out; a result can't be matched without one.
  const wire = calls.map((c, i): Json => ({ ...c, id: c.id || `call_${i}`, type: "function" }));
  const toolCalls = wire.map((c) => ({ id: String(c.id), name: String(c.function?.name ?? ""), input: parseInput(c.function?.arguments) }));
  return { text, toolCalls, turn: { role: "assistant", content: text, toolCalls, raw: { kind: "openai", message: { role: "assistant", content: text || null, ...extra, tool_calls: wire } } } };
}

/** `args` holds streamed argument text per block, still to be parsed. */
function anthropicOutcome(blocks: Json[], args: Map<Json, string> = new Map()): Outcome {
  const text = blocks.filter((b) => b?.type === "text").map((b) => b.text ?? "").join("");
  const toolCalls: ToolCall[] = [];
  for (const b of blocks) {
    if (b?.type !== "tool_use") continue;
    const input = parseInput(args.get(b) || b.input);
    b.input = input ?? {};
    toolCalls.push({ id: String(b.id), name: String(b.name), input });
  }
  return toolCalls.length ? { text, toolCalls, turn: { role: "assistant", content: text, toolCalls, raw: { kind: "anthropic", message: { role: "assistant", content: blocks } } } } : { text };
}

/** The error a provider put inside an answer that started out as a 200. */
export const embeddedError = (j: Json): unknown => (j.error ? j : j.choices?.[0]?.error ? { error: j.choices[0].error } : null);

export function readAnswer(kind: ProviderKind, j: unknown): Completion {
  if (!j || typeof j !== "object") throw new AiError("The AI provider sent an unreadable answer.", "bad_output");
  const { usage, content, choices } = j as Json;
  const tokens = { inputTokens: Number(usage?.input_tokens ?? usage?.prompt_tokens) || 0, outputTokens: Number(usage?.output_tokens ?? usage?.completion_tokens) || 0 };
  if (kind === "anthropic") return { ...anthropicOutcome(Array.isArray(content) ? content : []), ...tokens };
  const m = choices?.[0]?.message ?? {};
  return { ...openAiOutcome(textOf(m.content), m.tool_calls ?? [], m.reasoning_details ? { reasoning_details: m.reasoning_details } : {}), ...tokens };
}

/** Collects stream events. `push` returns true when the visible text grew. */
export function streamReader(kind: ProviderKind) {
  let text = "";
  let inputTokens = 0;
  let outputTokens = 0;
  const calls: Json[] = [];
  const details: unknown[] = [];
  const blocks: Json[] = [];
  const args = new Map<Json, string>();

  const grow = (piece: unknown) => {
    const t = textOf(piece);
    text += t;
    return t !== "";
  };

  const openAi = (delta: Json) => {
    for (const { index, function: fn, ...rest } of (delta.tool_calls ?? []) as Json[]) {
      // Servers that send whole calls may leave the index out: a new id is a new call.
      const at = typeof index === "number" ? index : rest.id && rest.id !== calls.at(-1)?.id ? calls.length : Math.max(0, calls.length - 1);
      const call = (calls[at] ??= { function: { name: "", arguments: "" } });
      for (const [k, v] of Object.entries(rest)) if (v != null && v !== "") call[k] = v;
      if (fn?.name) call.function.name = fn.name;
      if (fn?.arguments != null) call.function.arguments += typeof fn.arguments === "string" ? fn.arguments : JSON.stringify(fn.arguments);
    }
    if (Array.isArray(delta.reasoning_details)) details.push(...delta.reasoning_details);
    return grow(delta.content);
  };

  const anthropic = (e: Json) => {
    if (e.type === "content_block_start") {
      blocks[e.index ?? blocks.length] = { ...e.content_block };
      return grow(e.content_block?.text);
    }
    if (e.type !== "content_block_delta") return false;
    const d = e.delta ?? {};
    const block = (blocks[e.index ?? 0] ??= { type: "text", text: "" });
    if (d.type === "input_json_delta") args.set(block, (args.get(block) ?? "") + (d.partial_json ?? ""));
    else if (d.type === "thinking_delta") block.thinking = (block.thinking ?? "") + (d.thinking ?? "");
    else if (d.type === "signature_delta") block.signature = (block.signature ?? "") + (d.signature ?? "");
    else if (d.type === "text_delta") {
      block.text = (block.text ?? "") + (d.text ?? "");
      return grow(d.text);
    }
    return false;
  };

  return {
    push(e: Json): boolean {
      const usage = e.usage ?? e.message?.usage;
      if (usage) {
        inputTokens = Number(usage.input_tokens ?? usage.prompt_tokens) || inputTokens;
        outputTokens = Number(usage.output_tokens ?? usage.completion_tokens) || outputTokens;
      }
      return kind === "anthropic" ? anthropic(e) : openAi(e.choices?.[0]?.delta ?? {});
    },
    text: () => text,
    done(): Completion {
      const out = kind === "anthropic" ? anthropicOutcome(blocks.filter(Boolean), args) : openAiOutcome(text, calls.filter(Boolean), details.length ? { reasoning_details: details } : {});
      return { ...out, inputTokens, outputTokens };
    },
  };
}
