import { breakpointNames, buttonEmphases, entrancePresets, fontRoles, LinkSchema, RadiusStepOrPx, SpaceStepOrPx, spaceSteps, typeSteps, type Breakpoint, type LinkKind } from "@qubo/stylekit";
import { z } from "zod";
import { isBare, isResponsive, mapResponsive, type Responsive } from "./responsive";
import { CUSTOM_CSS_MAX, sanitizeCss, tuneValueSchema, type TuneValue } from "./tune";

/**
 * Field DSL.
 *
 * A block declares its fields once with `f.*`; from that single declaration we
 * derive the Zod schema (validation, migration, AI JSON schema), the default
 * props, the Puck editor fields, the blueprint placeholders and the
 * translation/asset walkers. Adding a field never means touching five files.
 */

export type FieldGroup = "content" | "layout" | "style" | "advanced";
/** `builder` fields are hidden from merchants (builder-only knobs). */
export type Audience = "merchant" | "builder";

export type FieldMeta = {
  label: string;
  /** Shown as help text and fed to the AI as the field's intent. */
  description?: string;
  group?: FieldGroup;
  audience?: Audience;
  placeholder?: string;
};

type Def<K extends string, T, X = {}> = {
  kind: K;
  schema: z.ZodType<T>;
  default: T;
  meta: FieldMeta;
} & X;

/**
 * `inline`: editable directly on the canvas. In the editor Puck then passes the
 * prop as a React element, so only enable it for copy rendered as children —
 * never for values used in attributes, URLs or string logic. Defaults to
 * `translatable`: non-translatable text is data (keys, URLs, addresses).
 */
export type TextDef = Def<"text", string, { multiline: boolean; translatable: boolean; inline: boolean; maxLength?: number }>;
export type RichtextDef = Def<"richtext", string, { translatable: boolean }>;
export type NumberDef = Def<"number", number, { min?: number; max?: number; step?: number; unit?: string }>;
export type ToggleDef = Def<"toggle", boolean>;
export type SelectOption<V extends string = string> = { value: V; label: string };
export type SelectDef<V extends string = string> = Def<
  "select",
  V,
  { options: readonly SelectOption<V>[]; display: "select" | "radio" | "segmented" }
>;
export type StepScale = "space" | "type";
export type StepDef = Def<"step", string, { scale: StepScale; steps: readonly string[] }>;
/** A step of a theme scale, or an exact number of px. `null` follows what `empty` names. */
export type LengthScale = "gap" | "radius";
export type LengthValue = SpaceStepOrPx | RadiusStepOrPx;
export type LengthDef = Def<"length", LengthValue | null, { scale: LengthScale; empty?: string }>;
export const anchorPoints = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
export type Anchor = (typeof anchorPoints)[number];
export type AnchorDef = Def<"anchor", Anchor>;
export type SchemeRefDef = Def<"scheme", string>;
export type TokenRefDef = Def<"token", string>;
export type FontRoleDef = Def<"fontRole", (typeof fontRoles)[number]>;
export type ButtonStyleDef = Def<"buttonStyle", string>;
export type EmphasisDef = Def<"emphasis", (typeof buttonEmphases)[number]>;
export type IconDef = Def<"icon", string>;
export type AnchorIdDef = Def<"anchorId", string>;

export type MediaValue = {
  /** Media-library asset. Preferred; `url` is kept alongside so rendering needs no lookup. */
  assetId?: string;
  /** Library URL (`/api/media/...`), or a plain URL for fixtures and external images. */
  url?: string;
  alt: string;
  /** Intrinsic size from the library, so the storefront reserves space (no layout shift). */
  width?: number;
  height?: number;
  /** Focal point, 0–1 on each axis, used for object-position. */
  focal?: { x: number; y: number };
};
export type MediaAccept = "image" | "video" | "any";
export type MediaDef = Def<"media", MediaValue | null, { accept: MediaAccept; translatableAlt: boolean }>;

export { linkActions, linkKinds, type LinkAction, type LinkKind } from "@qubo/stylekit";
/** `arg` is the prefilled message of a `whatsapp` link, the text to `copy` or the address to `share`. */
export type LinkValue = { kind: LinkKind; value: string; arg?: string; newTab?: boolean };
export type LinkDef = Def<"link", LinkValue>;

export type SlotNode = { type: string; props: Record<string, unknown> & { id?: string } };
export type SlotContent = SlotNode[];
export type SlotDef = Def<"slot", SlotContent, { allow?: string[]; disallow?: string[] }>;

// Recursive defs are interfaces so TypeScript resolves them lazily.
export interface ListDef<F extends FieldMap = FieldMap> extends Def<"list", InferValues<F>[]> {
  item: F;
  min?: number;
  max?: number;
  summary?: keyof F & string;
  itemLabel: string;
}
export interface GroupDef<F extends FieldMap = FieldMap> extends Def<"group", InferValues<F>> {
  fields: F;
  collapsed: boolean;
}

export interface ResponsiveDef<T = unknown> extends Def<"responsive", Responsive<T>> {
  inner: AnyFieldDef;
}

/**
 * Marks word ranges of a sibling text field (`of`) with a theme decor preset.
 * Ranges are character offsets keyed by the hash of the exact text they were
 * picked on, so every locale keeps its own and edited text drops stale marks.
 * `match` is a phrase fallback (case-insensitive, first hit) used when no
 * range matches, e.g. for AI-written or migrated content.
 */
export type DecorRange = { hash: string; at: [number, number][] };
export type DecorValue = { preset: string; match: string; ranges: DecorRange[] };
export type DecorDef = Def<"decor", DecorValue, { of: string }>;

/**
 * Forced line breaks of a sibling text field (`of`), per breakpoint. Offsets
 * are the ends of words, keyed like `DecorRange` by the hash of the exact text.
 * A breakpoint without its own list follows the smaller one; `[]` means none from there up.
 */
export type LineBreaks = Partial<Record<Breakpoint, number[]>>;
export type BreaksValue = { ranges: { hash: string; at: LineBreaks }[] };
export type BreaksDef = Def<"breaks", BreaksValue, { of: string }>;

/** Milliseconds. Edited with a 100ms-step slider plus an exact input. */
export type DurationDef = Def<"duration", number, { min: number; max: number }>;

/** "" = the theme easing; otherwise a named curve from `easingPresets` or any CSS easing. */
export type EasingDef = Def<"easing", string>;

/** Theme preset lists a field can point at. */
export const presetKinds = ["gradient", "surface", "decor", "effect", "transition", "textShadow", "shadow"] as const;
export type PresetKind = (typeof presetKinds)[number];
const presetSources: Record<PresetKind, string> = {
  gradient: "surfaces.gradients",
  surface: "surfaces.presets",
  decor: "decor",
  effect: "effects.presets",
  transition: "motion.transitions",
  textShadow: "shape.textShadows",
  shadow: "shape.shadows",
};
/**
 * A preset id from the theme. "" = none or inherit, per `empty`; with
 * `empty: "theme"`, "" follows the theme default and "none" switches it off.
 */
export type PresetDef = Def<"preset", string, { preset: PresetKind; empty: "none" | "inherit" | "theme" }>;

/** Fine-tune of the node itself: bounded offsets, sizes, margins, order and hiding, per breakpoint. Unset when empty. */
export type TuneDef = Def<"tune", TuneValue | undefined>;

/** Raw CSS scoped to the node. Builder only; never offered to merchants or to the AI. */
export type CssDef = Def<"css", string | undefined>;

export type AnyFieldDef =
  | TextDef
  | DecorDef
  | BreaksDef
  | DurationDef
  | EasingDef
  | PresetDef
  | RichtextDef
  | NumberDef
  | ToggleDef
  | SelectDef<any>
  | StepDef
  | LengthDef
  | AnchorDef
  | SchemeRefDef
  | TokenRefDef
  | FontRoleDef
  | ButtonStyleDef
  | EmphasisDef
  | IconDef
  | AnchorIdDef
  | MediaDef
  | LinkDef
  | SlotDef
  | ListDef<any>
  | GroupDef<any>
  | ResponsiveDef<any>
  | TuneDef
  | CssDef;

export type FieldKind = AnyFieldDef["kind"];
// An interface (not a type alias) breaks the AnyFieldDef ↔ FieldMap cycle.
export interface FieldMap {
  [key: string]: AnyFieldDef;
}

/** Stored prop values (what lives in the document JSON). */
export type InferValues<F extends FieldMap> = { [K in keyof F]: F[K]["default"] };

// ------------------------------------------------------------- builders ---

type Opts<T, X = {}> = Partial<FieldMeta> & { default?: T } & X;

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const meta = (o: Partial<FieldMeta>, fallback: string): FieldMeta => {
  const m: FieldMeta = { label: o.label ?? fallback };
  if (o.description) m.description = o.description;
  if (o.group) m.group = o.group;
  if (o.audience) m.audience = o.audience;
  if (o.placeholder) m.placeholder = o.placeholder;
  return m;
};

const describe = <S extends z.ZodType>(schema: S, m: FieldMeta): S =>
  schema.meta({ title: m.label, ...(m.description ? { description: m.description } : {}) }) as S;

export const spaceStepNames = Object.keys(spaceSteps) as (keyof typeof spaceSteps)[];
export const typeStepNames = typeSteps.map(String);

const mediaSchema = z
  .object({
    assetId: z.string().optional(),
    url: z.string().optional(),
    alt: z.string().default(""),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    focal: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
  })
  .nullable();

const decorSchema = z.object({
  preset: z.string().default(""),
  match: z.string().default(""),
  ranges: z
    .array(z.object({ hash: z.string(), at: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0)])) }))
    .default([]),
});

const breaksSchema = z.object({
  ranges: z
    .array(z.object({ hash: z.string(), at: z.object(Object.fromEntries(breakpointNames.map((bp) => [bp, z.array(z.number().int().min(0)).optional()]))) }))
    .default([]),
});

export const f = {
  text(o: Opts<string, { multiline?: boolean; translatable?: boolean; inline?: boolean; maxLength?: number }> = {}): TextDef {
    const m = meta(o, "Text");
    let s = z.string();
    if (o.maxLength) s = s.max(o.maxLength);
    const def: TextDef = {
      kind: "text",
      schema: describe(s, m),
      default: o.default ?? "",
      meta: { group: "content", ...m },
      multiline: o.multiline ?? false,
      translatable: o.translatable ?? true,
      inline: o.inline ?? o.translatable ?? true,
    };
    if (o.maxLength) def.maxLength = o.maxLength;
    return def;
  },

  /** Rich text (Puck's Tiptap field). Stored as HTML; rendered as React nodes. */
  richtext(o: Opts<string, { translatable?: boolean }> = {}): RichtextDef {
    const m = meta(o, "Text");
    return {
      kind: "richtext",
      schema: describe(z.string(), m),
      default: o.default ?? "",
      meta: { group: "content", ...m },
      translatable: o.translatable ?? true,
    };
  },

  number(o: Opts<number, { min?: number; max?: number; step?: number; unit?: string }> = {}): NumberDef {
    const m = meta(o, "Number");
    let s = z.number();
    if (o.min !== undefined) s = s.min(o.min);
    if (o.max !== undefined) s = s.max(o.max);
    return {
      kind: "number",
      schema: describe(s, m),
      default: o.default ?? o.min ?? 0,
      meta: m,
      ...(o.min !== undefined ? { min: o.min } : {}),
      ...(o.max !== undefined ? { max: o.max } : {}),
      ...(o.step !== undefined ? { step: o.step } : {}),
      ...(o.unit !== undefined ? { unit: o.unit } : {}),
    };
  },

  toggle(o: Opts<boolean> = {}): ToggleDef {
    const m = meta(o, "Enabled");
    return { kind: "toggle", schema: describe(z.boolean(), m), default: o.default ?? false, meta: m };
  },

  select<const V extends string>(
    options: readonly (V | SelectOption<V>)[],
    o: Opts<V, { display?: SelectDef["display"] }> = {},
  ): SelectDef<V> {
    const m = meta(o, "Option");
    const opts = options.map((op) =>
      typeof op === "string" ? { value: op, label: titleCase(op.replace(/-/g, " ")) } : op,
    );
    const values = opts.map((op) => op.value) as [V, ...V[]];
    return {
      kind: "select",
      schema: describe(z.enum(values) as unknown as z.ZodType<V>, m),
      default: o.default ?? values[0],
      meta: m,
      options: opts,
      display: o.display ?? (opts.length <= 3 ? "segmented" : "select"),
    };
  },

  /** Discrete dotted slider over a theme scale — never a raw px value. */
  step(scale: StepScale, o: Opts<string, { min?: string; max?: string }> = {}): StepDef {
    const all: readonly string[] = scale === "space" ? spaceStepNames : typeStepNames;
    const from = o.min ? all.indexOf(o.min) : 0;
    const to = o.max ? all.indexOf(o.max) : all.length - 1;
    const steps = all.slice(Math.max(0, from), to + 1);
    const m = meta(o, scale === "space" ? "Spacing" : "Size");
    return {
      kind: "step",
      schema: describe(z.enum(steps as [string, ...string[]]), m),
      default: o.default ?? steps[Math.floor(steps.length / 2)]!,
      meta: { group: "layout", ...m },
      scale,
      steps,
    };
  },

  /** A theme step or exact px. With `empty` the field may be left unset (`null`). */
  length(scale: LengthScale, o: Opts<LengthValue | null, { empty?: string }> = {}): LengthDef {
    const m = meta(o, scale === "gap" ? "Spacing" : "Corners");
    const value: z.ZodType<LengthValue> = scale === "gap" ? SpaceStepOrPx : RadiusStepOrPx;
    return {
      kind: "length",
      schema: describe(o.empty ? value.nullable() : value, m),
      default: o.default ?? (o.empty ? null : scale === "gap" ? { step: "md" } : { step: "lg" }),
      meta: { group: "style", ...m },
      scale,
      ...(o.empty ? { empty: o.empty } : {}),
    };
  },

  /** Figma-style 9-point alignment. */
  anchor(o: Opts<Anchor> = {}): AnchorDef {
    const m = meta(o, "Alignment");
    return {
      kind: "anchor",
      schema: describe(z.enum(anchorPoints), m),
      default: o.default ?? "center",
      meta: { group: "layout", ...m },
    };
  },

  /** A color scheme id from the active theme; "" inherits from the parent. */
  scheme(o: Opts<string> = {}): SchemeRefDef {
    const m = meta(o, "Color scheme");
    return { kind: "scheme", schema: describe(z.string(), m), default: o.default ?? "", meta: { group: "style", ...m } };
  },

  token(o: Opts<string> = {}): TokenRefDef {
    const m = meta(o, "Color");
    return { kind: "token", schema: describe(z.string(), m), default: o.default ?? "", meta: { group: "style", ...m } };
  },

  fontRole(o: Opts<(typeof fontRoles)[number]> = {}): FontRoleDef {
    const m = meta(o, "Font");
    return {
      kind: "fontRole",
      schema: describe(z.enum(fontRoles), m),
      default: o.default ?? "body",
      meta: { group: "style", ...m },
    };
  },

  /** Button style id from the theme; "" = theme default. */
  buttonStyle(o: Opts<string> = {}): ButtonStyleDef {
    const m = meta(o, "Button style");
    return {
      kind: "buttonStyle",
      schema: describe(z.string(), m),
      default: o.default ?? "",
      meta: { group: "style", ...m },
    };
  },

  emphasis(o: Opts<(typeof buttonEmphases)[number]> = {}): EmphasisDef {
    const m = meta(o, "Emphasis");
    return {
      kind: "emphasis",
      schema: describe(z.enum(buttonEmphases), m),
      default: o.default ?? "primary",
      meta: { group: "style", ...m },
    };
  },

  icon(o: Opts<string> = {}): IconDef {
    const m = meta(o, "Icon");
    return { kind: "icon", schema: describe(z.string(), m), default: o.default ?? "", meta: { group: "content", ...m } };
  },

  /** HTML id for in-page links (`#faq`). */
  anchorId(o: Opts<string> = {}): AnchorIdDef {
    const m = meta(o, "Section id");
    return {
      kind: "anchorId",
      schema: describe(z.string().regex(/^([a-z][a-z0-9-]*)?$/, "lowercase letters, digits and dashes"), m),
      default: o.default ?? "",
      meta: { group: "advanced", description: "Link to this section with #id.", ...m },
    };
  },

  media(o: Opts<MediaValue | null, { accept?: MediaAccept; translatableAlt?: boolean }> = {}): MediaDef {
    const m = meta(o, o.accept === "video" ? "Video" : "Image");
    return {
      kind: "media",
      schema: describe(mediaSchema, m) as z.ZodType<MediaValue | null>,
      default: o.default ?? { alt: "" },
      meta: { group: "content", ...m },
      accept: o.accept ?? "image",
      translatableAlt: o.translatableAlt ?? true,
    };
  },

  /** Word marks for the text field `of` (a sibling key). */
  decor(of: string, o: Opts<DecorValue> = {}): DecorDef {
    const m = meta(o, "Highlight");
    return {
      kind: "decor",
      schema: describe(decorSchema, m) as unknown as z.ZodType<DecorValue>,
      default: o.default ?? { preset: "", match: "", ranges: [] },
      meta: { group: "style", ...m },
      of,
    };
  },

  /** Forced line breaks for the text field `of` (a sibling key). */
  breaks(of: string, o: Opts<BreaksValue> = {}): BreaksDef {
    const m = meta(o, "Line breaks");
    return {
      kind: "breaks",
      schema: describe(breaksSchema, { ...m, description: `${m.description ? `${m.description} ` : ""}Composed in the editor; leave ranges empty.` }) as unknown as z.ZodType<BreaksValue>,
      default: o.default ?? { ranges: [] },
      meta: { group: "style", ...m },
      of,
    };
  },

  duration(o: Opts<number, { min?: number; max?: number }> = {}): DurationDef {
    const m = meta(o, "Duration");
    const min = o.min ?? 0;
    const max = o.max ?? 3000;
    return {
      kind: "duration",
      schema: describe(z.number().int().min(min).max(max), m),
      default: o.default ?? 300,
      meta: { group: "style", ...m },
      min,
      max,
    };
  },

  easing(o: Opts<string> = {}): EasingDef {
    const m = meta(o, "Easing");
    return { kind: "easing", schema: describe(z.string(), m), default: o.default ?? "", meta: { group: "style", ...m } };
  },

  preset(kind: PresetKind, o: Opts<string, { empty?: "none" | "inherit" | "theme" }> = {}): PresetDef {
    const m = meta(o, titleCase(kind));
    const source =
      o.empty === "theme"
        ? `Id from the theme's ${presetSources[kind]}; "" for the theme default, "none" for off.`
        : `Id from the theme's ${presetSources[kind]}; "" for ${o.empty ?? "none"}.`;
    return {
      kind: "preset",
      schema: describe(z.string(), { ...m, description: m.description ? `${m.description} ${source}` : source }),
      default: o.default ?? "",
      meta: { group: "style", ...m },
      preset: kind,
      empty: o.empty ?? "none",
    };
  },

  link(o: Opts<LinkValue> = {}): LinkDef {
    const m = meta(o, "Link");
    return {
      kind: "link",
      schema: describe(LinkSchema, m) as z.ZodType<LinkValue>,
      default: o.default ?? { kind: "url", value: "" },
      meta: { group: "content", ...m },
    };
  },

  /** Nested block area (Puck slot). */
  slot(o: Opts<SlotContent, { allow?: string[]; disallow?: string[] }> = {}): SlotDef {
    const m = meta(o, "Content");
    const node = z.looseObject({ type: z.string(), props: z.record(z.string(), z.unknown()) });
    return {
      kind: "slot",
      schema: describe(z.array(node), m) as unknown as z.ZodType<SlotContent>,
      default: o.default ?? [],
      meta: { group: "content", ...m },
      ...(o.allow ? { allow: o.allow } : {}),
      ...(o.disallow ? { disallow: o.disallow } : {}),
    };
  },

  /** Default items may be partial; missing props are filled from item field defaults. */
  list<F extends FieldMap>(
    item: F,
    o: Opts<Partial<InferValues<F>>[], { min?: number; max?: number; summary?: keyof F & string; itemLabel?: string }> = {},
  ): ListDef<F> {
    const m = meta(o, "Items");
    let s = z.array(objectSchema(item));
    if (o.min !== undefined) s = s.min(o.min);
    if (o.max !== undefined) s = s.max(o.max);
    return {
      kind: "list",
      schema: describe(s, m) as unknown as z.ZodType<InferValues<F>[]>,
      default: (o.default ?? []).map((it) => ({ ...defaultsOf(item), ...it })) as InferValues<F>[],
      meta: { group: "content", ...m },
      item,
      itemLabel: o.itemLabel ?? "Item",
      ...(o.min !== undefined ? { min: o.min } : {}),
      ...(o.max !== undefined ? { max: o.max } : {}),
      ...(o.summary !== undefined ? { summary: o.summary } : {}),
    };
  },

  group<F extends FieldMap>(fields: F, o: Opts<Partial<InferValues<F>>, { collapsed?: boolean }> = {}): GroupDef<F> {
    const m = meta(o, "Group");
    return {
      kind: "group",
      schema: describe(objectSchema(fields), m) as unknown as z.ZodType<InferValues<F>>,
      default: { ...defaultsOf(fields), ...(o.default ?? {}) } as InferValues<F>,
      meta: m,
      fields,
      collapsed: o.collapsed ?? true,
    };
  },

  /** One value per breakpoint of the shared list, mobile first; only `base` is required. */
  responsive<D extends AnyFieldDef>(inner: D, o: Opts<Responsive<D["default"]>> = {}): ResponsiveDef<D["default"]> {
    const m = meta(o, inner.meta.label);
    const s = z.object(Object.fromEntries(breakpointNames.map((bp) => [bp, bp === "base" ? inner.schema : inner.schema.optional()])));
    return {
      kind: "responsive",
      schema: describe(s, m) as unknown as z.ZodType<Responsive<D["default"]>>,
      default: o.default ?? { base: inner.default },
      meta: { ...inner.meta, ...m },
      inner,
    };
  },

  tune(o: Partial<FieldMeta> = {}): TuneDef {
    const m = meta(o, "Fine-tune");
    return { kind: "tune", schema: describe(tuneValueSchema.optional(), m), default: undefined, meta: { group: "layout", audience: "merchant", ...m } };
  },

  css(o: Partial<FieldMeta> = {}): CssDef {
    const m = meta(o, "Custom CSS");
    const s = z
      .string()
      .max(CUSTOM_CSS_MAX)
      .superRefine((text, ctx) => {
        const check = sanitizeCss(text);
        if (!check.ok) ctx.addIssue({ code: "custom", message: check.message });
      })
      .optional();
    return { kind: "css", schema: describe(s, m), default: undefined, meta: { group: "advanced", audience: "builder", ...m } };
  },
};

// ---------------------------------------------------------------- utils ---

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Object schema that fills missing props from field defaults. */
export function objectSchema(fields: FieldMap) {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, def] of Object.entries(fields)) {
    // A field with no default (the node fields) stays out of the document until it is set.
    shape[key] = def.default === undefined ? (def.schema as z.ZodType) : (def.schema as z.ZodType).default(() => structuredClone(def.default) as never);
  }
  return z.looseObject(shape);
}

export function defaultsOf<F extends FieldMap>(fields: F): InferValues<F> {
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(fields)) out[key] = structuredClone(def.default);
  return out as InferValues<F>;
}

/**
 * Fills missing props (recursing into groups and list items) from field defaults.
 * A bare value for a responsive field means "at every width".
 */
export function fillDefaults(fields: FieldMap, props: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(props ?? {}) };
  for (const [key, def] of Object.entries(fields)) {
    const v = out[key];
    if (v === undefined) out[key] = structuredClone(def.default);
    else if (def.kind === "responsive") {
      const steps = isBare(v) ? { base: v } : v;
      const { inner } = def;
      out[key] = inner.kind === "group" && isResponsive(steps) ? mapResponsive(steps, (step) => (isObject(step) ? fillDefaults(inner.fields, step) : step)) : steps;
    }
    else if (def.kind === "group" && v && typeof v === "object") out[key] = fillDefaults(def.fields, v as Record<string, unknown>);
    else if (def.kind === "list" && Array.isArray(v))
      out[key] = v.map((it) => (it && typeof it === "object" ? fillDefaults(def.item, it as Record<string, unknown>) : it));
  }
  return out;
}

export const isTranslatable = (def: AnyFieldDef) =>
  (def.kind === "text" || def.kind === "richtext") && def.translatable;

export const entranceOptions = ["inherit", ...entrancePresets] as const;
