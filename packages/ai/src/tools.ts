import type { Completion, CompleteOptions } from "./wire";
import { AI_LIMITS, type ChatTurn, type ToolSpec } from "./index";

/** What a tool answers. `ok: false` tells the model its call was refused, so it can correct it. */
export type ToolAnswer = { ok: boolean; content: string };

export type ToolRun = {
  /** The model's closing words; when it was cut short, the last thing it said. */
  text: string;
  steps: number;
  inputTokens: number;
  outputTokens: number;
  /** `done`: the model finished. The others are the cap or the person that ended it. */
  stop: "done" | "steps" | "tokens" | "stopped";
};

export type ToolRunOptions = {
  tools: ToolSpec[];
  /** One model call. Injected, so usage is recorded by the caller and tests need no network. */
  model: (turns: ChatTurn[], opts: CompleteOptions, onText: (soFar: string) => void) => Promise<Completion>;
  call: (name: string, input: Record<string, unknown>) => ToolAnswer | Promise<ToolAnswer>;
  onText?: (soFar: string) => void;
  signal?: AbortSignal;
  maxSteps?: number;
  /** Input and output tokens over the whole run. */
  maxTokens?: number;
  /** Output limit of each model call. */
  maxOutput?: number;
};

/**
 * Lets the model call tools until it has nothing left to ask. One step is one
 * model call. Provider errors are thrown; a stop by the caller is not an error,
 * because the calls answered so far stand.
 */
export async function runTools(turns: readonly ChatTurn[], o: ToolRunOptions): Promise<ToolRun> {
  const history = [...turns];
  const run: ToolRun = { text: "", steps: 0, inputTokens: 0, outputTokens: 0, stop: "done" };
  const ended = (stop: ToolRun["stop"]) => ({ ...run, stop });
  const maxSteps = o.maxSteps ?? AI_LIMITS.composerSteps;
  const maxTokens = o.maxTokens ?? AI_LIMITS.composerRunTokens;

  for (;;) {
    if (o.signal?.aborted) return ended("stopped");
    if (run.steps >= maxSteps) return ended("steps");
    if (run.inputTokens + run.outputTokens >= maxTokens) return ended("tokens");
    const timeout = AbortSignal.timeout(AI_LIMITS.composerTimeoutMs);
    let out: Completion;
    try {
      out = await o.model(
        history,
        { tools: o.tools, maxTokens: o.maxOutput ?? AI_LIMITS.composerOutputTokens, signal: o.signal ? AbortSignal.any([o.signal, timeout]) : timeout },
        (soFar) => o.onText?.(soFar),
      );
    } catch (e) {
      if (o.signal?.aborted) return ended("stopped");
      throw e;
    }
    run.steps++;
    run.inputTokens += out.inputTokens;
    run.outputTokens += out.outputTokens;
    if (out.text.trim()) run.text = out.text.trim();
    if (!out.toolCalls?.length) return run;

    history.push(out.turn ?? { role: "assistant", content: out.text, toolCalls: out.toolCalls });
    for (const c of out.toolCalls) {
      if (o.signal?.aborted) return ended("stopped");
      const answer = c.input ? await o.call(c.name, c.input) : { ok: false, content: "The arguments were not a JSON object. Send the call again with valid JSON." };
      history.push({ role: "tool", toolCallId: c.id, content: answer.content, ...(answer.ok ? {} : { isError: true }) });
    }
  }
}
