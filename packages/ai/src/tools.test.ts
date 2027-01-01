import { expect, test } from "bun:test";
import { AI_LIMITS, overBudget, type ChatTurn } from "./index";
import { runTools, type ToolRunOptions } from "./tools";
import type { Completion } from "./wire";

const says = (text: string): Completion => ({ text, inputTokens: 10, outputTokens: 5 });
const asks = (...calls: [string, Record<string, unknown> | null][]): Completion => {
  const toolCalls = calls.map(([name, input], i) => ({ id: `c${i}`, name, input }));
  return { ...says(""), toolCalls, turn: { role: "assistant", content: "", toolCalls, raw: { kind: "anthropic", message: { signed: true } } } };
};

function scripted(answers: Completion[], more: Partial<ToolRunOptions> = {}) {
  const sent: ChatTurn[][] = [];
  const called: string[] = [];
  const result = runTools([{ role: "user", content: "go" }], {
    tools: [],
    model: async (turns) => {
      sent.push([...turns]);
      return answers.shift() ?? asks(["again", {}]);
    },
    call: (name) => {
      called.push(name);
      return name === "bad" ? { ok: false, content: "Unknown field" } : { ok: true, content: "fine" };
    },
    ...more,
  });
  return { sent, called, result };
}

test("answers every call, hands refusals back and keeps the provider's own turn", async () => {
  const s = scripted([asks(["bad", {}], ["add", { a: 1 }]), asks(["add", null]), says("Added.")]);
  expect(await s.result).toEqual({ text: "Added.", steps: 3, inputTokens: 30, outputTokens: 15, stop: "done" });
  expect(s.called).toEqual(["bad", "add"]);
  const [, first, second] = s.sent;
  expect(first![1]).toMatchObject({ raw: { message: { signed: true } } });
  expect(first!.slice(2)).toEqual([
    { role: "tool", toolCallId: "c0", content: "Unknown field", isError: true },
    { role: "tool", toolCallId: "c1", content: "fine" },
  ]);
  expect(second!.at(-1)).toMatchObject({ role: "tool", isError: true });
});

test("stops at the step cap and at the token cap", async () => {
  expect(await scripted([]).result).toMatchObject({ steps: 12, stop: "steps" });
  expect(await scripted([], { maxTokens: 40 }).result).toMatchObject({ steps: 3, stop: "tokens" });
});

test("a stop ends the run without an error, even in the middle of a model call", async () => {
  const c = new AbortController();
  const s = scripted([asks(["add", {}])], {
    signal: c.signal,
    model: async (turns, opts) => {
      if (turns.length === 1) return asks(["add", {}]);
      c.abort();
      opts.signal!.throwIfAborted();
      return says("never");
    },
  });
  expect(await s.result).toMatchObject({ steps: 1, stop: "stopped" });
  expect(s.called).toEqual(["add"]);
});

test("a provider error is thrown", async () => {
  expect(
    scripted([], {
      model: async () => {
        throw new Error("down");
      },
    }).result,
  ).rejects.toThrow("down");
});

test("the Composer has a monthly cap of its own", () => {
  const used = { tokens: AI_LIMITS.composerMonthlyTokens, composerTokens: AI_LIMITS.composerMonthlyTokens };
  expect(overBudget("composer", used, null)).toBe(true);
  expect(overBudget("draft", used, null)).toBe(false);
  expect(overBudget("composer", { tokens: 10, composerTokens: 10 }, 10)).toBe(true);
});
