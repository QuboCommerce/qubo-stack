import type { ReactNode } from "react";
import type { z } from "zod";
import { chromeToResponsive, SectionChrome, sectionChrome, sectionChromeFields, type SectionChromeValue } from "./chrome";
import type { BlockContext, Capability, RenderMetadata } from "./context";
import { isBare } from "./responsive";
import { isTuned } from "./tune";
import {
  defaultsOf,
  f,
  fillDefaults,
  objectSchema,
  type AnyFieldDef,
  type FieldMap,
  type GroupDef,
  type InferValues,
  type ListDef,
  type RichtextDef,
  type SlotDef,
} from "./fields";

export const blockCategories = {
  layout: "Layout",
  elements: "Elements",
  sections: "Sections",
  commerce: "Shop",
  booking: "Booking",
  leads: "Leads",
  blog: "Blog",
  site: "Site",
} as const;
export type BlockCategory = keyof typeof blockCategories;

/** section = top-level page band with chrome; element/layout = composable inside slots. */
export type BlockKind = "section" | "element" | "layout";

/** Matches Puck's slot render function. */
export type SlotRender = (props?: {
  className?: string;
  style?: React.CSSProperties;
  minEmptyHeight?: number | string;
  allow?: string[];
  disallow?: string[];
  as?: React.ElementType;
  ref?: React.Ref<Element>;
}) => ReactNode;

type RenderValue<D extends AnyFieldDef> = D extends SlotDef
  ? SlotRender
  : D extends RichtextDef
    ? ReactNode
    : D extends ListDef<infer F>
      ? RenderValues<F>[]
      : D extends GroupDef<infer F>
        ? RenderValues<F>
        : D["default"];

/** Props as a block's render function receives them (slots are components, richtext is nodes). */
export type RenderValues<F extends FieldMap> = { [K in keyof F]: RenderValue<F[K]> };

/** A responsive value may also be written bare: one value for every width. */
type DeepPartial<T> = T extends unknown[] ? T : T extends { base: infer V } ? V | Partial<T> : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

export type BlockPreset<F extends FieldMap = FieldMap> = {
  id: string;
  label: string;
  description?: string;
  props: DeepPartial<InferValues<F>>;
};

export type BlockInput<F extends FieldMap> = {
  /** PascalCase component type stored in documents. Never rename once shipped. */
  name: string;
  label: string;
  /** One sentence; shown in the add-block modal and given to the AI. */
  description: string;
  category: BlockCategory;
  icon?: string;
  keywords?: string[];
  /** Bump when the props shape changes and add a migration. */
  version?: number;
  requires?: Capability[];
  /** Section kit this block belongs to; offered only when the theme turns the kit on. */
  kit?: string;
  fields: F;
  presets?: BlockPreset<F>[];
  /** version → upgrade props from (version - 1) to version. */
  migrate?: Record<number, (props: Record<string, unknown>) => Record<string, unknown>>;
  render: (props: RenderValues<F> & { id: string }, ctx: BlockContext) => ReactNode;
};

export type BlockDefinition<F extends FieldMap = FieldMap> = Omit<BlockInput<F>, "render" | "version" | "presets"> & {
  kind: BlockKind;
  version: number;
  presets: BlockPreset<F>[];
  schema: z.ZodType<InferValues<F>>;
  defaults: InferValues<F> & { _v: number };
  /** Puck-shaped render: receives raw Puck props (with `puck`). */
  component: (props: Record<string, unknown>) => ReactNode;
};

type PuckProps = Record<string, unknown> & {
  id?: string;
  puck?: { metadata?: RenderMetadata; isEditing?: boolean; dragRef?: BlockContext["dragRef"] };
};

/**
 * Props every node has on top of its block's own fields. Declared once here, not
 * per block; both are unset until used, so stored documents do not change.
 */
export const nodeFields = { tune: f.tune(), css: f.css() };

function contextFrom(props: PuckProps): BlockContext {
  return {
    id: props.id ?? "",
    isEditing: props.puck?.isEditing ?? false,
    metadata: props.puck?.metadata ?? {},
    dragRef: props.puck?.dragRef ?? null,
    tuned: isTuned(props.tune) || (typeof props.css === "string" && props.css.trim() !== ""),
  };
}

function build<F extends FieldMap>(input: BlockInput<F>, kind: BlockKind, wrap?: (props: PuckProps, ctx: BlockContext, inner: ReactNode) => ReactNode): BlockDefinition<F> {
  const version = input.version ?? 1;
  const { render, ...rest } = { ...input, fields: { ...input.fields, ...nodeFields } as unknown as F };
  const component = (raw: Record<string, unknown>) => {
    // Fill props missing from older documents / partial preset children so
    // render functions can rely on every declared field being present.
    // Published documents are stored as saved; upgrade old nodes on the fly.
    let upgraded = raw;
    for (let v = typeof raw._v === "number" ? raw._v : 1; v < version; v++) {
      const step = input.migrate?.[v + 1];
      if (step) upgraded = { ...step(upgraded), puck: raw.puck, id: raw.id };
    }
    const props = fillDefaults(rest.fields, upgraded) as PuckProps;
    const ctx = contextFrom(props);
    const inner = render(props as unknown as RenderValues<F> & { id: string }, ctx);
    return wrap ? wrap(props, ctx, inner) : inner;
  };
  return {
    ...rest,
    kind,
    version,
    presets: input.presets ?? [],
    schema: objectSchema(rest.fields) as unknown as z.ZodType<InferValues<F>>,
    defaults: { ...defaultsOf(rest.fields), _v: version },
    component,
  };
}

/** An element or layout primitive — composable inside slots. */
export function defineBlock<F extends FieldMap>(input: BlockInput<F> & { kind?: Exclude<BlockKind, "section"> }) {
  return build(input, input.kind ?? "element");
}

/**
 * A page section: gains the Section Chrome (`section` prop) automatically.
 * `chrome` overrides the chrome defaults for this section type only.
 */
export function defineSection<F extends FieldMap>(
  input: Omit<BlockInput<F>, "presets"> & {
    chrome?: DeepPartial<SectionChromeValue>;
    presets?: BlockPreset<F & { section: typeof sectionChrome }>[];
  },
) {
  const { chrome: chromeDefaults, ...rest } = input;
  const chrome = chromeDefaults
    ? f.group(sectionChromeFields, {
        label: "Section",
        collapsed: false,
        default: fillDefaults(sectionChromeFields, mergeProps(sectionChromeFields, sectionChrome.default, chromeDefaults)) as SectionChromeValue,
      })
    : sectionChrome;
  // v2 of every section: width and spacing in the chrome became responsive.
  const own = rest.migrate?.[2];
  input = {
    ...rest,
    version: Math.max(rest.version ?? 1, 2),
    migrate: { ...rest.migrate, 2: (props) => chromeToResponsive(own ? own(props) : props) },
  } as BlockInput<F>;
  const fields = { ...input.fields, section: chrome };
  return build<F & { section: typeof sectionChrome }>(
    { ...input, fields } as unknown as BlockInput<F & { section: typeof sectionChrome }>,
    "section",
    (props, ctx, inner) => (
      <SectionChrome type={input.name} value={props.section as never} ctx={ctx}>
        {inner}
      </SectionChrome>
    ),
  );
}

// ------------------------------------------------------------- registry ---

export type BlockRegistry = {
  blocks: Record<string, BlockDefinition>;
  get(name: string): BlockDefinition | undefined;
  list(filter?: { capabilities?: readonly Capability[]; kind?: BlockKind }): BlockDefinition[];
};

export function createRegistry(defs: BlockDefinition<any>[]): BlockRegistry {
  const blocks: Record<string, BlockDefinition> = {};
  for (const def of defs) {
    if (blocks[def.name]) throw new Error(`Duplicate block name "${def.name}"`);
    blocks[def.name] = def as BlockDefinition;
  }
  return {
    blocks,
    get: (name) => blocks[name],
    list: (filter = {}) =>
      Object.values(blocks).filter(
        (b) =>
          (!filter.kind || b.kind === filter.kind) &&
          (!filter.capabilities || (b.requires ?? []).every((c) => filter.capabilities!.includes(c))),
      ),
  };
}

// --------------------------------------------------------------- nodes ---

let counter = 0;
export const newNodeId = (type: string) =>
  `${type}-${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function mergeValue(def: AnyFieldDef | undefined, base: unknown, patch: unknown): unknown {
  if (patch === undefined) return base;
  switch (def?.kind) {
    case "group":
      return isRecord(patch) ? mergeProps(def.fields, isRecord(base) ? base : {}, patch) : patch;
    // `{ px }` replaces `{ step }`: the two never sit side by side.
    case "length":
      return patch;
    case "responsive": {
      const from = isRecord(base) ? base : {};
      if (isBare(patch)) return { base: mergeValue(def.inner, from.base, patch) };
      const out = { ...from };
      for (const [key, value] of Object.entries(patch as Record<string, unknown>)) out[key] = mergeValue(def.inner, from[key], value);
      return out;
    }
    default:
      return deepMerge(base, patch);
  }
}

/** `deepMerge` that knows the fields: a bare value for a responsive field stands for every width, and replaces what the widths had. */
export function mergeProps(fields: FieldMap, base: Record<string, unknown>, patch: Record<string, unknown> | undefined): Record<string, unknown> {
  const out = { ...base };
  for (const [key, value] of Object.entries(patch ?? {})) out[key] = mergeValue(Object.hasOwn(fields, key) ? fields[key] : undefined, out[key], value);
  return out;
}

function deepMerge<T>(base: T, patch: unknown): T {
  if (patch === undefined) return base;
  if (Array.isArray(patch) || patch === null || typeof patch !== "object") return patch as T;
  if (base === null || typeof base !== "object" || Array.isArray(base)) return patch as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch)) out[k] = deepMerge(out[k], v);
  return out as T;
}
