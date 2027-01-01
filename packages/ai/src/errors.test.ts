import { describe, expect, test } from "bun:test";
import { providerError } from "./errors";

const read = (status: number, body: unknown, key?: string) => providerError(status, typeof body === "string" ? body : JSON.stringify(body), key);

// Recorded from each provider's live endpoint with an invalid key.
const WRONG_KEY: Record<string, [number, unknown]> = {
  openai: [401, { error: { message: "Incorrect API key provided: invalid-***hape. You can find your API key at https://platform.openai.com/account/api-keys.", type: "invalid_request_error", param: null, code: "invalid_api_key" } }],
  anthropic: [401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" }, request_id: "req_1" }],
  google: [400, [{ error: { code: 400, message: "Please pass a valid API key", status: "INVALID_ARGUMENT" } }]],
  meta: [401, { error: { code: "invalid_api_key", message: "Unauthorized", param: null, type: "authentication_error" } }],
  mistral: [401, { detail: "Invalid API Key" }],
  xai: [400, { code: "invalid-argument", error: "Incorrect API key provided. You can obtain an API key from https://console.x.ai." }],
  groq: [401, { error: { message: "Invalid API Key", type: "invalid_request_error", code: "invalid_api_key" } }],
  openrouter: [401, { error: { message: "Missing Authentication header", code: 401 } }],
};

describe("providerError", () => {
  for (const [provider, [status, body]] of Object.entries(WRONG_KEY)) test(`wrong key at ${provider}`, () => expect(read(status, body).code).toBe("key"));

  // From the providers' error documentation.
  const cases: [string, number, unknown, string][] = [
    ["Meta: unknown model", 404, { error: { message: "The model `bogus-model` does not exist or is not available", type: "invalid_request_error", param: null, code: "model_not_found" } }, "model"],
    ["Anthropic: unknown model", 404, { type: "error", error: { type: "not_found_error", message: "model: claude-nope" } }, "model"],
    ["Mistral: unknown model", 400, { object: "error", message: "Invalid model: nope", type: "invalid_model", code: "1500" }, "model"],
    ["OpenRouter: unknown model", 400, { error: { message: "nope/nope is not a valid model ID", code: 400 } }, "model"],
    ["empty 404: wrong address", 404, "", "address"],
    ["Meta: billing", 402, { error: { message: "Billing account issue. Please check your account status.", type: "billing_error", code: "billing_not_configured" } }, "credit"],
    ["OpenAI: no credit is a 429", 429, { error: { message: "You exceeded your current quota, please check your plan and billing details.", type: "insufficient_quota", code: "insufficient_quota" } }, "credit"],
    ["Anthropic: no credit is a 400", 400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } }, "credit"],
    ["Anthropic: spend cap is a 429", 429, { type: "error", error: { type: "rate_limit_error", message: "You have reached your API usage limits: ...", details: { error_code: "enforced_spend_limit_reached" } } }, "credit"],
    ["Google: rate limit mentions billing", 429, [{ error: { code: 429, message: "You exceeded your current quota, please check your plan and billing details.", status: "RESOURCE_EXHAUSTED" } }], "rate_limit"],
    ["403: access", 403, { error: { message: "Country, region, or territory not supported", code: "unsupported_country_region_territory" } }, "access"],
    ["prompt too long", 400, { error: { message: "This model's maximum context length is 8192 tokens.", code: "context_length_exceeded" } }, "too_long"],
    ["Meta: overloaded", 503, { error: { message: "The backend is temporarily overloaded. Please retry.", type: "server_error", code: "service_overloaded" } }, "outage"],
    ["gateway timeout", 504, "<html>504</html>", "timeout"],
    ["anything else", 400, { error: { message: "`top_p`: The number must be `<= 1.0`.", type: "invalid_request_error", param: "top_p", code: null } }, "provider"],
    ["error inside a 200: OpenRouter", 200, { error: { code: 429, message: "Rate limit exceeded", metadata: { error_type: "rate_limit_exceeded" } } }, "rate_limit"],
    ["error inside a stream: Anthropic", 200, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, "outage"],
  ];
  for (const [name, status, body, code] of cases) test(name, () => expect(read(status, body).code).toBe(code as never));

  test("keeps the provider's words but never the key", () => {
    const e = read(400, { error: { message: "Bad header for my-secret-value and sk-proj-abcdefghijkl" } }, "my-secret-value");
    expect(e.detail).toBe("Bad header for ••• and •••");
    expect(e.message).not.toContain("secret");
    expect(read(502, "<html><body>Bad gateway</body></html>").detail).toBeNull();
  });
});
