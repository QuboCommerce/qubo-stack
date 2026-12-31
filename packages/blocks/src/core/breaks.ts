import { breakpointNames, type Breakpoint } from "@qubo/stylekit";
import { hashText } from "./document";
import type { BreaksValue, LineBreaks } from "./fields";

/** Offsets a line may be broken at: the end of every word but the last. */
export const breakPoints = (text: string): number[] => [...text.matchAll(/\S(?=\s+\S)/g)].map((m) => m.index + 1);

/** The breaks composed for this exact text, if any. Another text has another hash, so stale breaks never apply. */
export const breaksFor = (text: string, value: BreaksValue | undefined): LineBreaks | undefined => {
  if (!value?.ranges?.length || !text) return undefined;
  const hash = hashText(text);
  return value.ranges.find((r) => r.hash === hash)?.at;
};

/** Breaks in effect at a breakpoint: its own, else those of the nearest smaller one. `[]` is a choice too: no breaks. */
export const breaksAt = (at: LineBreaks | undefined, bp: Breakpoint): number[] => {
  for (let i = breakpointNames.indexOf(bp); at && i >= 0; i--) {
    const own = at[breakpointNames[i]!];
    if (own) return own;
  }
  return [];
};

/** Every forced break of the text, in order, with the breakpoints it is active at. */
export function lineBreaks(text: string, value: BreaksValue | undefined): { offset: number; at: Breakpoint[] }[] {
  const at = breaksFor(text, value);
  if (!at) return [];
  const active = new Map<number, Breakpoint[]>();
  for (const bp of breakpointNames) {
    for (const offset of new Set(breaksAt(at, bp))) {
      if (offset > 0 && offset < text.length) active.set(offset, [...(active.get(offset) ?? []), bp]);
    }
  }
  return [...active].map(([offset, bps]) => ({ offset, at: bps })).sort((a, b) => a.offset - b.offset);
}

/** Marks the element whose lines are composed, so its own balancing stops where they are. */
export function linesAttribute(text: string, value: BreaksValue | undefined): { "data-lines"?: string } {
  const breaks = lineBreaks(text, value);
  if (!breaks.length) return {};
  return { "data-lines": breakpointNames.filter((bp) => breaks.some((b) => b.at.includes(bp))).join(" ") };
}
