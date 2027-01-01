/** What went wrong with a model call. The admin has one translated sentence per code. */
export type AiErrorCode =
  // Before the call
  | "not_entitled"
  | "not_configured"
  | "disabled"
  | "budget"
  | "unsupported"
  | "no_key"
  | "key_unreadable"
  | "address_missing"
  | "address_invalid"
  | "address_private"
  // Answered by the provider
  | "key"
  | "access"
  | "model"
  | "address"
  | "credit"
  | "rate_limit"
  | "too_long"
  | "outage"
  | "provider"
  // No usable answer
  | "network"
  | "timeout"
  | "bad_output"
  | "not_found"
  | "nothing_to_answer";

export class AiError extends Error {
  constructor(
    message: string,
    readonly code: AiErrorCode,
    /** The provider's own words (in its language, key-like text masked), to show next to a translated message. */
    readonly detail: string | null = null,
  ) {
    super(message);
  }
}

const ENGLISH = {
  key: "The API key was refused",
  access: "The provider refused access for this key",
  model: "The provider doesn't know this model",
  address: "No chat API at this address",
  credit: "The provider account has no credit left",
  rate_limit: "The provider's rate limit was reached",
  too_long: "The request is too long for this model",
  outage: "The provider has a problem",
  timeout: "The AI provider took too long to answer",
  provider: "The AI provider refused the request",
} as const;

const KEY_LIKE = /\b(?:sk|gsk|xai|pk|key|LLM|AIza|AQ)[-_.][\w.*-]{8,}|\bAIza[\w-]{20,}/g;

/** Providers quote the key they refuse; nothing of it may reach a page, a log or the usage table. */
export function maskKeys(text: string, apiKey?: string | null) {
  return (apiKey ? text.replaceAll(apiKey, "•••") : text).replace(KEY_LIKE, "•••");
}

type Parsed = { message: string; tags: string; status: number | null };

const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/**
 * Reads the shapes providers answer errors in: `{error:{message,type,code}}` (OpenAI, Groq, Meta,
 * OpenRouter, Anthropic), the same inside an array (Google), `{code,error:"…"}` (xAI), and
 * `{detail}` or `{message,type,code}` (Mistral).
 */
function parse(raw: unknown): Parsed {
  const body = (Array.isArray(raw) ? raw[0] : raw) as Record<string, any> | null;
  if (!body || typeof body !== "object") return { message: str(body), tags: "", status: null };
  const e = (body.error && typeof body.error === "object" ? body.error : body) as Record<string, any>;
  const first = Array.isArray(body.detail) ? body.detail[0]?.msg : body.detail;
  return {
    message: str(e.message) || str(body.error) || str(first) || str(body.message),
    tags: [e.type, e.code, e.status, e.details?.error_code, e.metadata?.error_type, e.param].map(str).filter(Boolean).join(" ").toLowerCase(),
    status: typeof e.code === "number" && e.code >= 400 && e.code < 600 ? e.code : null,
  };
}

function classify(status: number, { message, tags }: Parsed): keyof typeof ENGLISH {
  const says = (re: RegExp) => re.test(message);
  const is = (re: RegExp) => re.test(tags);
  // xAI and Google answer 400 to a wrong key.
  if (status === 401 || is(/invalid_api_key|authentication/) || says(/(incorrect|invalid|valid|expired) (x-)?api[ -]key|api key (not valid|expired)/i)) return "key";
  // Codes, not words: Google's ordinary rate limit message also mentions billing.
  if (status === 402 || is(/insufficient_quota|billing|payment_required|spend_limit/) || (status !== 429 && says(/credit balance|\bcredits?\b/i))) return "credit";
  if (is(/context_length|too_large/) || status === 413 || says(/context (length|window)|prompt is too long|too many tokens/i)) return "too_long";
  if (is(/model_not_found|invalid_model/) || says(/invalid model|not a valid model|(unknown|no such) model|model\b.*(not exist|not found|not available|decommissioned|no longer)/i)) return "model";
  if (status === 404) return says(/model/i) ? "model" : "address";
  if (status === 403 || is(/permission/)) return "access";
  if (status === 429 || is(/rate_limit/)) return "rate_limit";
  if (status === 408 || status === 504 || is(/timeout/)) return "timeout";
  if (status >= 500 || is(/overloaded|server_error|api_error|unavailable/)) return "outage";
  return "provider";
}

/** AiError for a refusal: an HTTP error, or an error a provider put inside a 200 answer or a stream. */
export function providerError(status: number, text: string, apiKey?: string | null): AiError {
  let parsed: Parsed;
  try {
    parsed = parse(JSON.parse(text));
  } catch {
    // An HTML error page says nothing useful to the reader.
    parsed = { message: /^\s*</.test(text) ? "" : text.trim(), tags: "", status: null };
  }
  const code = classify(status >= 400 ? status : (parsed.status ?? 0), parsed);
  const detail = maskKeys(parsed.message, apiKey).replace(/\s+/g, " ").trim().slice(0, 300) || null;
  return new AiError(`${ENGLISH[code]}${status >= 400 ? ` (${status})` : ""}${detail ? `: ${detail}` : "."}`, code, detail);
}
