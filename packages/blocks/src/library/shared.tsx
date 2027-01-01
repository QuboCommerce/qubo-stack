import type { CSSProperties, ReactNode } from "react";
import { breakpointNames, type Breakpoint } from "@qubo/stylekit";
import { mapResponsive, valueAt, type Anchor, type NodeRoot, type Responsive } from "../core";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export const gap = (step: string) => `var(--qb-gap-${step})`;
export const typeSize = (step: string | number) => {
  const n = Number(step);
  return `var(--qb-step-${n < 0 ? `n${-n}` : n})`;
};

/** Inline styles of a type step: its size, and the line height the theme gives it, if any. */
export const typeStep = (step: string | number) => ({ fontSize: typeSize(step), "--qb-type-leading": stepLeadingVar(step) }) as CSSProperties;
export const stepLeadingVar = (step: string | number) => typeSize(step).replace(/\)$/, "-leading)");

/** Maps a 9-point anchor to flex alignment for a given direction. */
export function anchorFlex(anchor: Anchor, direction: "column" | "row") {
  const [v, h] = anchorParts(anchor);
  const main = direction === "column" ? v : h;
  const cross = direction === "column" ? h : v;
  const map = { start: "flex-start", center: "center", end: "flex-end" } as const;
  return { justifyContent: map[main], alignItems: map[cross] };
}

/** `anchorFlex` where the alignment, the direction or both differ per breakpoint. Widths that change nothing are left out. */
export function anchorSteps(align: Responsive<Anchor>, direction: Responsive<"column" | "row">) {
  const at = (bp: Breakpoint) => anchorFlex(valueAt(align, bp), valueAt(direction, bp));
  const pick = (key: keyof ReturnType<typeof anchorFlex>) =>
    Object.fromEntries(breakpointNames.filter((bp, i) => i === 0 || at(bp)[key] !== at(breakpointNames[i - 1]!)[key]).map((bp) => [bp, at(bp)[key]])) as Responsive<string>;
  return { justify: pick("justifyContent"), items: pick("alignItems") };
}

export function anchorParts(anchor: Anchor): ["start" | "center" | "end", "start" | "center" | "end"] {
  const v = anchor.startsWith("top") ? "start" : anchor.startsWith("bottom") ? "end" : "center";
  const h = anchor.endsWith("left") ? "start" : anchor.endsWith("right") ? "end" : "center";
  return [v, h];
}

export const textAlignOf = (anchor: Anchor): CSSProperties["textAlign"] => {
  const [, h] = anchorParts(anchor);
  return h === "start" ? "start" : h === "end" ? "end" : "center";
};

export const alignOptions = ["inherit", "start", "center", "end"] as const;
export type AlignOption = (typeof alignOptions)[number];
export const textAlign = (a: AlignOption): CSSProperties["textAlign"] => (a === "inherit" ? undefined : a);

export const aspectRatios = ["auto", "1/1", "4/3", "3/2", "16/9", "21/9", "4/5", "3/4", "2/3", "9/16"] as const;
export const aspectOptions = aspectRatios.map((r) => ({ value: r, label: r === "auto" ? "Original" : r.replace("/", ":") }));

export const radiusOptions = ["none", "sm", "md", "lg", "xl", "full"] as const;

/** `root`: the node handle, when this placeholder stands in for a whole block. */
export function Empty({ label, ctx, minHeight = 96, root }: { label: string; ctx: { isEditing: boolean }; minHeight?: number; root?: NodeRoot }) {
  if (!ctx.isEditing) return null;
  return (
    <div {...root} className="qb-empty" style={{ minHeight }}>
      {label}
    </div>
  );
}

export function Richtext({ value, className, style, root }: { value: ReactNode; className?: string; style?: CSSProperties; root?: NodeRoot }) {
  // In the editor an empty text still needs its root, or it could not be selected.
  if ((value === "" || value == null) && !root?.ref) return null;
  return (
    <div {...root} className={cx("qb-prose", className)} style={style}>
      {value}
    </div>
  );
}
