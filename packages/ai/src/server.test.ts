import { expect, test } from "bun:test";

process.env.DATABASE_URL ??= "postgres://x:y@127.0.0.1:1/x";
const { complete } = await import("./server");

test("complete speaks both wire formats", async () => {
  const seen: { url: string; headers: Record<string, string>; body: any }[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    const anthropic = url.includes("/messages");
    return Response.json(anthropic ? { content: [{ type: "text", text: "hi" }], usage: { input_tokens: 5, output_tokens: 2 } } : { choices: [{ message: { content: "yo" } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
  }) as typeof fetch;
  try {
    const turns = [{ role: "system" as const, content: "sys" }, { role: "user" as const, content: "u" }];
    expect(await complete({ kind: "openai", baseUrl: "http://x/v1/", apiKey: "k", model: "m" }, turns, { json: true })).toEqual({ text: "yo", inputTokens: 7, outputTokens: 3 });
    expect(seen[0].url).toBe("http://x/v1/chat/completions");
    expect(seen[0].headers.authorization).toBe("Bearer k");
    expect(seen[0].body.response_format).toEqual({ type: "json_object" });
    expect(await complete({ kind: "anthropic", baseUrl: "http://a/v1", apiKey: "k", model: "m" }, turns)).toEqual({ text: "hi", inputTokens: 5, outputTokens: 2 });
    expect(seen[1].headers["x-api-key"]).toBe("k");
    expect(seen[1].body.system).toBe("sys");
    expect(seen[1].body.messages).toEqual([{ role: "user", content: "u" }]);
  } finally {
    globalThis.fetch = real;
  }
});

test("complete reports refused keys", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => Response.json({ error: { message: "Incorrect API key" } }, { status: 401 })) as unknown as typeof fetch;
  try {
    await expect(complete({ kind: "openai", baseUrl: "http://x", apiKey: "bad", model: "m" }, [])).rejects.toMatchObject({ code: "key" });
  } finally {
    globalThis.fetch = real;
  }
});

test("private URLs are refused only when the instance says so", async () => {
  const { assertAllowedUrl } = await import("./server");
  await expect(assertAllowedUrl("ftp://x")).rejects.toMatchObject({ code: "address_invalid" });
  await assertAllowedUrl("http://127.0.0.1:11434/v1");
  process.env.AI_PRIVATE_URLS = "deny";
  try {
    await expect(assertAllowedUrl("http://127.0.0.1:11434/v1")).rejects.toMatchObject({ code: "address_private" });
    await expect(assertAllowedUrl("http://[::1]/v1")).rejects.toMatchObject({ code: "address_private" });
    await expect(assertAllowedUrl("http://192.168.1.4/v1")).rejects.toMatchObject({ code: "address_private" });
    await assertAllowedUrl("http://8.8.8.8/v1");
  } finally {
    delete process.env.AI_PRIVATE_URLS;
  }
});

test("completeStream reads both wire formats across chunk borders", async () => {
  const { completeStream } = await import("./server");
  const real = globalThis.fetch;
  const body = (lines: unknown[]) => {
    const bytes = new TextEncoder().encode(lines.map((l) => `event: x\r\ndata: ${typeof l === "string" ? l : JSON.stringify(l)}\r\n\r\n`).join(""));
    return new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7));
        c.close();
      },
    });
  };
  const sse = { headers: { "content-type": "text/event-stream" } };
  const turns = [{ role: "user" as const, content: "u" }];
  try {
    globalThis.fetch = (async () => new Response(body([{ choices: [{ delta: { content: "Hé" } }] }, { choices: [{ delta: { content: "llo" } }] }, { choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } }, "[DONE]"]), sse)) as unknown as typeof fetch;
    const seen: string[] = [];
    expect(await completeStream({ kind: "openai", baseUrl: "http://x/v1", apiKey: null, model: "m" }, turns, {}, (t) => seen.push(t))).toEqual({ text: "Héllo", inputTokens: 7, outputTokens: 3 });
    expect(seen).toEqual(["Hé", "Héllo"]);

    globalThis.fetch = (async () =>
      new Response(body([{ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 1 } } }, { type: "content_block_delta", delta: { type: "text_delta", text: "hi" } }, { type: "message_delta", usage: { output_tokens: 2 } }]), sse)) as unknown as typeof fetch;
    expect(await completeStream({ kind: "anthropic", baseUrl: "http://a/v1", apiKey: "k", model: "m" }, turns, {}, () => {})).toEqual({ text: "hi", inputTokens: 5, outputTokens: 2 });

    globalThis.fetch = (async () => Response.json({ choices: [{ message: { content: "whole" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } })) as unknown as typeof fetch;
    expect((await completeStream({ kind: "openai", baseUrl: "http://x/v1", apiKey: null, model: "m" }, turns, {}, () => {})).text).toBe("whole");
  } finally {
    globalThis.fetch = real;
  }
});
