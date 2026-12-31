import { breakpointNames, breakpoints, type Breakpoint } from "@qubo/stylekit";
import { z } from "zod";

/**
 * Fine-tune: typed, bounded adjustments on one node, per breakpoint. A key that
 * is not set at a step follows the step below it; an empty tune is not stored.
 */

const anchors = ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"] as const;

export const tuneLengthUnits = ["px", "%", "vw", "ch", "rem"] as const;
export const tuneHeightUnits = ["px", "vh", "svh"] as const;
export type TuneLength = { v: number; u: (typeof tuneLengthUnits)[number] };
export type TuneHeight = { v: number; u: (typeof tuneHeightUnits)[number] };

/** Bounds of every numeric key; the schema and the editor both read this. */
export const tuneBounds = {
  x: { min: -600, max: 600, step: 1 },
  y: { min: -600, max: 600, step: 1 },
  scale: { min: 0.2, max: 3, step: 0.01 },
  rotate: { min: -180, max: 180, step: 1 },
  mt: { min: -400, max: 400, step: 1 },
  mb: { min: -400, max: 400, step: 1 },
  ml: { min: -400, max: 400, step: 1 },
  mr: { min: -400, max: 400, step: 1 },
  order: { min: -9, max: 9, step: 1 },
  z: { min: -1, max: 50, step: 1 },
  opacity: { min: 0, max: 1, step: 0.05 },
  size: { min: 0, max: 4000, step: 1 },
} as const;

const bounded = (key: keyof typeof tuneBounds) => z.number().min(tuneBounds[key].min).max(tuneBounds[key].max);
const length = z.strictObject({ v: bounded("size"), u: z.enum(tuneLengthUnits) });
const height = z.strictObject({ v: bounded("size"), u: z.enum(tuneHeightUnits) });
const inlineMargin = z.union([bounded("ml"), z.literal("auto")]);

export const tuneSchema = z.strictObject({
  x: bounded("x").optional(),
  y: bounded("y").optional(),
  scale: bounded("scale").optional(),
  rotate: bounded("rotate").optional(),
  origin: z.enum(anchors).optional(),
  width: length.optional(),
  maxWidth: length.optional(),
  minWidth: length.optional(),
  minHeight: height.optional(),
  mt: bounded("mt").optional(),
  mb: bounded("mb").optional(),
  ml: inlineMargin.optional(),
  mr: inlineMargin.optional(),
  order: bounded("order").int().optional(),
  z: bounded("z").int().optional(),
  opacity: bounded("opacity").optional(),
  hide: z.boolean().optional(),
});
export type Tune = z.infer<typeof tuneSchema>;
export type TuneKey = keyof Tune;
export const tuneKeys = Object.keys(tuneSchema.shape) as TuneKey[];

export type TuneValue = { base: Tune } & { [K in Exclude<Breakpoint, "base">]?: Tune };

export const tuneValueSchema = z.strictObject(
  Object.fromEntries(breakpointNames.map((bp) => [bp, bp === "base" ? tuneSchema : tuneSchema.optional()])),
) as unknown as z.ZodType<TuneValue>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Steps that hold at least one key. */
export const tunedSteps = (value: unknown): Breakpoint[] =>
  isObject(value) ? breakpointNames.filter((bp) => isObject(value[bp]) && Object.values(value[bp] as object).some((v) => v !== undefined)) : [];

export const isTuned = (value: unknown) => tunedSteps(value).length > 0;

/** Drops unset keys and empty steps; `undefined` when nothing is left, which is how an empty tune is stored. */
export function cleanTune(value: Partial<Record<Breakpoint, Tune>> | undefined): TuneValue | undefined {
  const out: Partial<Record<Breakpoint, Tune>> = {};
  for (const bp of tunedSteps(value)) out[bp] = Object.fromEntries(Object.entries(value![bp]!).filter(([, v]) => v !== undefined)) as Tune;
  return Object.keys(out).length ? ({ base: {}, ...out } as TuneValue) : undefined;
}

/** Every key as it applies at `bp`: its own value or the nearest one below. */
export function tuneAt(value: Partial<Record<Breakpoint, Tune>> | undefined, bp: Breakpoint): Tune {
  const out: Record<string, unknown> = {};
  for (const step of breakpointNames.slice(0, breakpointNames.indexOf(bp) + 1)) {
    for (const [k, v] of Object.entries(value?.[step] ?? {})) if (v !== undefined) out[k] = v;
  }
  return out as Tune;
}

// ------------------------------------------------------------------ css ---

const px = (n: number) => (n === 0 ? "0" : `${n}px`);
const size = (l: { v: number; u: string }) => (l.v === 0 ? "0" : `${l.v}${l.u}`);
const origin = (a: string) => a.replace("-", " ");

/**
 * One declaration group: the keys it reads and the CSS it writes from the tune in
 * effect. Layout declarations are `!important` because blocks set some of them
 * inline; the transform and opacity ones are not, so entrance animations still run.
 */
const groups: { keys: TuneKey[]; css: (t: Tune) => string }[] = [
  { keys: ["x", "y"], css: (t) => `translate: ${px(t.x ?? 0)} ${px(t.y ?? 0)};` },
  { keys: ["scale"], css: (t) => `scale: ${t.scale};` },
  { keys: ["rotate"], css: (t) => `rotate: ${t.rotate}deg;` },
  { keys: ["origin"], css: (t) => `transform-origin: ${origin(t.origin!)};` },
  { keys: ["width"], css: (t) => `width: ${size(t.width!)} !important;` },
  { keys: ["maxWidth"], css: (t) => `max-width: ${size(t.maxWidth!)} !important;` },
  { keys: ["minWidth"], css: (t) => `min-width: ${size(t.minWidth!)} !important;` },
  { keys: ["minHeight"], css: (t) => `min-height: ${size(t.minHeight!)} !important;` },
  { keys: ["mt"], css: (t) => `margin-block-start: ${px(t.mt!)} !important;` },
  { keys: ["mb"], css: (t) => `margin-block-end: ${px(t.mb!)} !important;` },
  { keys: ["ml"], css: (t) => `margin-inline-start: ${t.ml === "auto" ? "auto" : px(t.ml!)} !important;` },
  { keys: ["mr"], css: (t) => `margin-inline-end: ${t.mr === "auto" ? "auto" : px(t.mr!)} !important;` },
  { keys: ["order"], css: (t) => `order: ${t.order} !important;` },
  { keys: ["z"], css: (t) => `position: relative; z-index: ${t.z} !important;` },
  { keys: ["opacity"], css: (t) => `opacity: ${t.opacity};` },
];

/**
 * Rules for one node. `hide` is written as width ranges rather than per step, so
 * showing the node again higher up needs no guess at its display value.
 */
export function tuneCss(selector: string, value: TuneValue): string {
  const out: string[] = [];
  for (const bp of tunedSteps(value)) {
    const own = value[bp]!;
    const effective = tuneAt(value, bp);
    const declarations = groups
      .filter((g) => g.keys.some((k) => own[k] !== undefined))
      .map((g) => g.css(effective))
      .join(" ");
    if (!declarations) continue;
    const rule = `${selector} { ${declarations} }`;
    out.push(bp === "base" ? rule : `@media (min-width: ${breakpoints[bp]}px) { ${rule} }`);
  }
  const hidden = breakpointNames.map((bp) => tuneAt(value, bp).hide === true);
  for (let i = 0; i < hidden.length; i++) {
    if (!hidden[i] || hidden[i - 1]) continue;
    let end = i;
    while (hidden[end + 1]) end++;
    const from = breakpoints[breakpointNames[i]!];
    const next = breakpointNames[end + 1];
    const query = [from ? `(min-width: ${from}px)` : "", next ? `(max-width: ${breakpoints[next] - 0.02}px)` : ""].filter(Boolean).join(" and ");
    const rule = `${selector} { display: none !important; }`;
    out.push(query ? `@media ${query} { ${rule} }` : rule);
  }
  return out.join("\n");
}

// ----------------------------------------------------------- custom css ---

export const CUSTOM_CSS_MAX = 4000;

export type CssCheck = { ok: true; css: string } | { ok: false; message: string };

const banned: [RegExp, string][] = [
  [/<\//, "</ is not allowed"],
  [/\\/, "Backslash escapes are not allowed"],
  [/@import/i, "@import is not allowed"],
  [/@charset/i, "@charset is not allowed"],
  [/expression\s*\(/i, "expression() is not allowed"],
  [/javascript\s*:/i, "javascript: is not allowed"],
  [/behavior\s*:/i, "behavior: is not allowed"],
  [/(image-set|image|src)\s*\(/i, "image-set(), image() and src() are not allowed; use url() with a media library path"],
];

const allowedUrl = /^(data:image\/[a-z0-9.+-]+[;,]|\/api\/media\/)/i;

/**
 * Checks the text of a node's CSS box. The text is later wrapped in the node's
 * selector, so it must not be able to close that rule or load anything external.
 */
export function sanitizeCss(input: unknown): CssCheck {
  if (typeof input !== "string") return { ok: false, message: "Custom CSS must be text" };
  if (input.length > CUSTOM_CSS_MAX) return { ok: false, message: `Custom CSS is longer than ${CUSTOM_CSS_MAX} characters` };
  const css = input.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
  if (css.includes("/*")) return { ok: false, message: "A comment is not closed" };
  for (const [pattern, message] of banned) if (pattern.test(css)) return { ok: false, message };
  for (const m of css.matchAll(/url\s*\(\s*(["']?)([^"')]*)\1\s*\)?/gi)) {
    if (!allowedUrl.test(m[2]!.trim())) return { ok: false, message: "url() may only hold a data:image/ value or a media library path" };
  }
  let depth = 0;
  let quote = "";
  for (const ch of css) {
    if (quote) {
      if (ch === quote) quote = "";
      else if (ch === "\n") return { ok: false, message: "A quoted string is not closed" };
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth < 0) return { ok: false, message: "Braces are not balanced" };
  }
  if (quote) return { ok: false, message: "A quoted string is not closed" };
  if (depth !== 0) return { ok: false, message: "Braces are not balanced" };
  return { ok: true, css };
}
