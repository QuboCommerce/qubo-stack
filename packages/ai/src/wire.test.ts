import { afterEach, describe, expect, test } from "bun:test";
import { AI_LIMITS, featureSupport, PROVIDERS, type ChatTurn, type ToolSpec } from "./index";
import { buildRequest, readAnswer, type Endpoint } from "./wire";

process.env.DATABASE_URL ??= "postgres://x:y@127.0.0.1:1/x";
const { complete, completeStream } = await import("./server");

const at = (provider: string, model = "m"): Endpoint => {
  const p = PROVIDERS.find((x) => x.id === provider)!;
  return { provider, kind: p.kind, baseUrl: p.baseUrl ?? "http://127.0.0.1:1/v1", apiKey: "k", model };
};
const ask: ChatTurn[] = [{ role: "system", content: "sys" }, { role: "user", content: "What is the weather in Seattle?" }];
const weather: ToolSpec = { name: "get_weather", description: "Current weather", parameters: { type: "object", properties: { location: { type: "string" } }, required: ["location"] } };

const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));
/** Answers each request in turn and returns the bodies that were sent. */
function serve(...answers: (() => Response)[]) {
  const sent: any[] = [];
  globalThis.fetch = (async (_: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return answers[Math.min(sent.length, answers.length) - 1]();
  }) as unknown as typeof fetch;
  return sent;
}
const events = (...list: unknown[]) => () => new Response(list.map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });

describe("request per provider", () => {
  const room = 100 + AI_LIMITS.reasoningTokens;
  const body = (id: string, opts = {}) => buildRequest(at(id), ask, { maxTokens: 100, temperature: 0, json: true, ...opts }, true).body;

  test("OpenAI: current token field, low effort, no temperature", () => {
    expect(body("openai")).toMatchObject({ max_completion_tokens: room, reasoning_effort: "low", response_format: { type: "json_object" }, stream_options: { include_usage: true } });
    expect(body("openai")).not.toHaveProperty("max_tokens");
    expect(body("openai")).not.toHaveProperty("temperature");
    expect(body("openai", { tools: [weather] }).reasoning_effort).toBe("none");
  });
  test("Anthropic: effort in output_config, no temperature", () => {
    expect(body("anthropic")).toMatchObject({ max_tokens: room, output_config: { effort: "low" }, system: "sys", stream: true });
    expect(body("anthropic")).not.toHaveProperty("temperature");
  });
  test("Google: documented address and bearer key", () => {
    const r = buildRequest(at("google", "gemini-helium"), ask, {}, false);
    expect(r.url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(r.headers.authorization).toBe("Bearer k");
    expect(r.body).toMatchObject({ model: "gemini-helium", reasoning_effort: "low" });
  });
  test("Meta: no JSON mode, effort low", () => {
    expect(buildRequest(at("meta"), ask, {}, false).url).toBe("https://api.meta.ai/v1/chat/completions");
    expect(body("meta")).toMatchObject({ max_completion_tokens: room, reasoning_effort: "low" });
    expect(body("meta")).not.toHaveProperty("response_format");
  });
  test("Mistral: top_p 1 at temperature 0, no stream_options", () => {
    expect(body("mistral")).toMatchObject({ temperature: 0, top_p: 1, max_tokens: room });
    expect(body("mistral")).not.toHaveProperty("stream_options");
    expect(body("mistral", { temperature: 0.3 })).not.toHaveProperty("top_p");
  });
  test("own server: the plain format and the exact limit", () => {
    expect(body("custom")).toMatchObject({ temperature: 0, max_tokens: 100 });
    expect(body("custom")).not.toHaveProperty("reasoning_effort");
  });
});

describe("settings a model refuses", () => {
  const refuse = (message: string) => () => Response.json({ error: { message, type: "invalid_request_error" } }, { status: 400 });
  const fine = () => Response.json({ choices: [{ message: { content: "ready" } }] });

  test("are dropped one by one, then the answer counts", async () => {
    const sent = serve(refuse("Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead."), refuse("Unsupported value: 'temperature' does not support 0.3"), fine);
    expect((await complete(at("custom"), ask)).text).toBe("ready");
    expect(sent[1]).toMatchObject({ max_completion_tokens: 800, temperature: 0.3 });
    expect(sent[2]).not.toHaveProperty("temperature");
  });
  test("other refusals are not repeated", async () => {
    const sent = serve(refuse("Invalid model: nope"));
    await expect(complete(at("custom"), ask)).rejects.toMatchObject({ code: "model" });
    expect(sent).toHaveLength(1);
  });
});

test("errors inside a 200 and broken connections are errors", async () => {
  serve(() => Response.json({ choices: [{ error: { code: 502, message: "Provider returned error" }, message: { content: "" } }] }));
  await expect(complete(at("openrouter"), ask)).rejects.toMatchObject({ code: "outage" });
  serve(events({ choices: [{ delta: { content: "Hal" } }] }, { error: { code: 429, message: "Rate limit exceeded" }, choices: [{ delta: { content: "" }, finish_reason: "error" }] }));
  await expect(completeStream(at("openrouter"), ask, {}, () => {})).rejects.toMatchObject({ code: "rate_limit" });
  globalThis.fetch = (async () => {
    throw new TypeError("Header 'authorization' has invalid value: 'Bearer my-secret'");
  }) as unknown as typeof fetch;
  const e = await complete({ ...at("openai"), apiKey: "my-secret" }, ask).catch((x) => x);
  expect(e.code).toBe("network");
  expect(e.message).not.toContain("my-secret");
});

describe("tool calls, openai format", () => {
  // Meta's documented answer; OpenAI, Groq and Mistral document the same shape.
  const call = { id: "call_abc123", type: "function", function: { name: "get_weather", arguments: '{"location": "Seattle, WA"}' } };

  test("round trip", async () => {
    const sent = serve(() => Response.json({ choices: [{ message: { role: "assistant", content: null, tool_calls: [{ ...call, extra_content: { signature: "s" } }] }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 85, completion_tokens: 24 } }));
    const out = await complete(at("meta"), ask, { tools: [weather] });
    expect(sent[0].tools).toEqual([{ type: "function", function: weather }]);
    expect(out).toMatchObject({ text: "", inputTokens: 85, outputTokens: 24, toolCalls: [{ id: "call_abc123", name: "get_weather", input: { location: "Seattle, WA" } }] });
    await complete(at("meta"), [...ask, out.turn!, { role: "tool", toolCallId: "call_abc123", content: "15 degrees" }], { tools: [weather] });
    // Unknown fields carry reasoning signatures (Gemini) and go back untouched.
    expect(sent[1].messages.slice(2)).toEqual([
      { role: "assistant", content: null, tool_calls: [{ ...call, extra_content: { signature: "s" } }] },
      { role: "tool", tool_call_id: "call_abc123", content: "15 degrees" },
    ]);
  });

  test("streamed in pieces, two calls at once", async () => {
    const piece = (index: number, rest: object) => ({ choices: [{ delta: { tool_calls: [{ index, ...rest }] } }] });
    serve(events(piece(0, { id: "a", type: "function", function: { name: "get_weather", arguments: "" } }), piece(0, { function: { arguments: '{"location":' } }), piece(1, { id: "b", function: { name: "get_weather", arguments: '{"location":"Gent"}' } }), piece(0, { function: { arguments: '"Brussel"}' } }), "[DONE]"));
    expect((await completeStream(at("openai"), ask, { tools: [weather] }, () => {})).toolCalls).toEqual([
      { id: "a", name: "get_weather", input: { location: "Brussel" } },
      { id: "b", name: "get_weather", input: { location: "Gent" } },
    ]);
  });

  test("whole calls without index or id, and arguments that aren't JSON", () => {
    expect(readAnswer("openai", { choices: [{ message: { tool_calls: [{ function: { name: "x", arguments: '{"a":' } }] } }] }).toolCalls).toEqual([{ id: "call_0", name: "x", input: null }]);
  });
});

describe("tool calls, anthropic format", () => {
  const use = { type: "tool_use", id: "toolu_01A09q90qw90lq917835lq9", name: "get_weather", input: { location: "San Francisco, CA", unit: "celsius" } };

  test("round trip keeps the thinking block", async () => {
    const content = [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text: "I'll check." }, use];
    const sent = serve(() => Response.json({ content, stop_reason: "tool_use", usage: { input_tokens: 5, output_tokens: 9 } }));
    const out = await complete(at("anthropic"), ask, { tools: [weather] });
    expect(sent[0].tools).toEqual([{ name: "get_weather", description: "Current weather", input_schema: weather.parameters }]);
    expect(out).toMatchObject({ text: "I'll check.", toolCalls: [{ id: use.id, name: "get_weather", input: use.input }] });
    await complete(at("anthropic"), [...ask, out.turn!, { role: "tool", toolCallId: use.id, content: "15 degrees" }, { role: "tool", toolCallId: "t2", content: "no such city", isError: true }]);
    expect(sent[1].messages.slice(1)).toEqual([
      { role: "assistant", content },
      { role: "user", content: [{ type: "tool_result", tool_use_id: use.id, content: "15 degrees" }, { type: "tool_result", tool_use_id: "t2", content: "no such city", is_error: true }] },
    ]);
  });

  test("streamed arguments (documented event sequence)", async () => {
    const json = (partial_json: string) => ({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json } });
    serve(
      events(
        { type: "message_start", message: { usage: { input_tokens: 472, output_tokens: 2 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Okay" } },
        { type: "content_block_stop", index: 0 },
        { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_01T1x1fJ34qAmk2tNTrN7Up6", name: "get_weather", input: {} } },
        ...["", '{"location":', ' "San', " Francisc", "o,", ' CA"}'].map(json),
        { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 89 } },
      ),
    );
    const seen: string[] = [];
    const out = await completeStream(at("anthropic"), ask, { tools: [weather] }, (t) => seen.push(t));
    expect(seen).toEqual(["Okay"]);
    expect(out).toMatchObject({ text: "Okay", inputTokens: 472, outputTokens: 89, toolCalls: [{ name: "get_weather", input: { location: "San Francisco, CA" } }] });
    expect((out.turn as any).raw.message.content[1].input).toEqual({ location: "San Francisco, CA" });
  });
});

test("calls made by one provider can continue at another", () => {
  const turn: ChatTurn = { role: "assistant", content: "", toolCalls: [{ id: "1", name: "x", input: { a: 1 } }], raw: { kind: "openai", message: {} } };
  expect(buildRequest(at("anthropic"), [turn], {}, false).body.messages).toEqual([{ role: "assistant", content: [{ type: "tool_use", id: "1", name: "x", input: { a: 1 } }] }]);
});

test("feature support follows provider and model", () => {
  expect(featureSupport("openai", "gpt-6-luna", "composer")).toBe(true);
  expect(featureSupport("openai", "gpt-6.1-terra", "composer")).toBe(false);
  expect(featureSupport("openai", "gpt-6.1-terra", "assistant")).toBe(true);
  expect(featureSupport("openrouter", "some/model", "composer")).toBeNull();
  expect(featureSupport("custom", "llama", "assistant")).toBeNull();
  expect(featureSupport("custom", "llama", "triage")).toBe(true);
});
