import { breakpointNames, perBreakpoint, type Breakpoint } from "@qubo/stylekit";
import type { CSSProperties } from "react";

/** One value per breakpoint, mobile first. A step that is not set follows the one below it. */
export type Responsive<T> = { base: T } & { [K in Exclude<Breakpoint, "base">]?: T };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export const isResponsive = (v: unknown): v is Responsive<unknown> => isObject(v) && "base" in v;

/** One value for every width, as opposed to an object of breakpoints. An empty object is neither: it changes nothing. */
export const isBare = (v: unknown) => !isObject(v) || (Object.keys(v).length > 0 && !breakpointNames.some((bp) => bp in v));

/** The step whose value is in effect at `bp`. */
export const stepInEffect = (value: Responsive<unknown>, bp: Breakpoint): Breakpoint =>
  breakpointNames.slice(0, breakpointNames.indexOf(bp) + 1).filter((b) => value[b] !== undefined).at(-1) ?? "base";

export const valueAt = <T>(value: Responsive<T>, bp: Breakpoint): T => value[stepInEffect(value, bp)] as T;

export const hasOverrides = (value: Responsive<unknown>) => breakpointNames.some((b) => b !== "base" && value[b] !== undefined);

/** Same steps, other values. A set step stays set even when `fn` returns undefined for it. */
export const mapResponsive = <T, U>(value: Responsive<T>, fn: (v: T) => U): Responsive<U> =>
  Object.fromEntries(breakpointNames.filter((b) => value[b] !== undefined || b === "base").map((b) => [b, fn(value[b] as T)])) as Responsive<U>;

/** Block migration for fields that became responsive: a stored single value turns into `{ base }`. Safe to run twice. */
export const toResponsive =
  (...keys: string[]) =>
  (props: Record<string, unknown>): Record<string, unknown> => {
    const out = { ...props };
    for (const k of keys) if (out[k] !== undefined && !isObject(out[k])) out[k] = { base: out[k] };
    return out;
  };

// ------------------------------------------------------------- rendering ---

const varName = (name: string, bp: Breakpoint) => `--qb-${name}${bp === "base" ? "" : `-${bp}`}`;

/**
 * Inline variables for the layout blocks' own rules (`--qb-cols`, `--qb-cols-md`...).
 * base, md and lg are always written because they inherit into nested blocks;
 * the other steps do not inherit, so they appear only when set.
 */
export function stepVars(name: string, value: Responsive<string | number>): CSSProperties {
  const out: Record<string, string | number> = {};
  for (const bp of breakpointNames) {
    if (value[bp] !== undefined || bp === "base" || bp === "md" || bp === "lg") out[varName(name, bp)] = valueAt(value, bp);
  }
  return out as CSSProperties;
}

/** Media rules reading the variables of `stepVars`. `defaults` holds the value a step has when nothing is set. */
export function stepRules(name: string, defaults: Partial<Record<Breakpoint, string | number>>, rule: (value: string, bp: Breakpoint) => string): string {
  const read = (bp: Breakpoint): string => {
    const below = breakpointNames[breakpointNames.indexOf(bp) - 1];
    const fallback = defaults[bp] ?? (below ? read(below) : undefined);
    return `var(${varName(name, bp)}${fallback === undefined ? "" : `, ${fallback}`})`;
  };
  return perBreakpoint((bp) => rule(read(bp), bp));
}

/** Keeps the steps `stepVars` leaves out from leaking into nested blocks of the same kind. */
export const stepVarRegistrations = (...names: string[]) =>
  names.flatMap((n) => (["sm", "xl", "2xl"] as const).map((bp) => `@property ${varName(n, bp)} { syntax: "*"; inherits: false; }`)).join("\n");

/** Style properties any block can vary per breakpoint: class suffix to CSS property. */
const responsiveProperties = {
  gap: "gap",
  justify: "justify-content",
  items: "align-items",
  text: "text-align",
  minh: "min-height",
  size: "font-size",
  mx: "margin-inline",
  aspect: "aspect-ratio",
  height: "height",
  leading: "--qb-type-leading",
  radius: "--qb-frame-radius",
  corners: "border-radius",
  "media-radius": "--qb-media-radius",
  columns: "grid-template-columns",
  "section-pt": "--qb-section-pt",
  "section-pb": "--qb-section-pb",
  container: "--qb-container",
  gutter: "--qb-gutter",
  backdrop: "--qb-backdrop-radius",
  "section-radius": "--qb-section-radius",
} as const;
type ResponsiveProperty = keyof typeof responsiveProperties;

/** Doubled class: these replace inline styles, so they have to win over a block's own rules. */
export const responsivePropertyCss = perBreakpoint((bp) =>
  Object.entries(responsiveProperties)
    .map(([key, property]) => `.qb-r-${key}.qb-r-${key} { ${property}: var(${varName(`r-${key}`, bp)}); }`)
    .join(" "),
);

const camel = (property: string) => (property.startsWith("--") ? property : property.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()));

/**
 * Class and inline style for values that may differ per breakpoint. One value
 * for every width stays a plain inline style; `undefined` leaves the property alone.
 * Pass the result of `mapResponsive`: a step counts when its key is there.
 */
export function responsiveStyle(values: Partial<Record<ResponsiveProperty, Responsive<string | undefined>>>): { className?: string; style: CSSProperties } {
  const style: Record<string, string | undefined> = {};
  const classes: string[] = [];
  for (const [key, value] of Object.entries(values) as [ResponsiveProperty, Responsive<string | undefined>][]) {
    const steps = breakpointNames.filter((bp) => bp in value);
    if (steps.length < 2) {
      style[camel(responsiveProperties[key])] = value.base;
      continue;
    }
    classes.push(`qb-r-${key}`);
    // `initial` empties the variable, which unsets the property that reads it.
    let current: string | undefined;
    for (const bp of breakpointNames) {
      if (steps.includes(bp)) current = value[bp];
      style[varName(`r-${key}`, bp)] = current ?? "initial";
    }
  }
  return { ...(classes.length ? { className: classes.join(" ") } : {}), style: style as CSSProperties };
}

/** CSS of a step of the theme's space scale. */
export const gap = (step: string) => `var(--qb-gap-${step})`;
