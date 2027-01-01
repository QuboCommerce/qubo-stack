import type { Breakpoint, Theme } from "@qubo/stylekit";
import { lineBreaks } from "./breaks";
import type { BlockRegistry } from "./define";
import { getPath, slotPaths } from "./document";
import type { AnyFieldDef, Audience, BreaksValue, DecorValue, FieldGroup, FieldMap, LengthValue, LinkValue, MediaValue, SlotNode } from "./fields";
import { presetList } from "./puck";
import { isResponsive, valueAt } from "./responsive";
import { isTuned, tuneAt, type TuneValue } from "./tune";

/**
 * How the Studio settings panel lays out a block: which tab a field sits in, what counts as
 * changed, the one-line summaries and the search. No React here, so all of it can be tested.
 */

export const panelTabs = ["content", "layout", "style", "advanced"] as const satisfies readonly FieldGroup[];

export type PanelField = { key: string; path: string; def: AnyFieldDef };
export type Panel = Record<FieldGroup, PanelField[]>;

/** Fields an audience may see. */
export const visibleFields = (fields: FieldMap, audience: Audience, prefix = ""): PanelField[] =>
  Object.entries(fields)
    .filter(([, def]) => audience === "builder" || def.meta.audience !== "builder")
    .map(([key, def]) => ({ key, path: prefix ? `${prefix}.${key}` : key, def }));

/** Tabs of a block: its own fields first, then the section settings, Fine-tune closing Layout. */
export function panelOf(fields: FieldMap, audience: Audience): Panel {
  const own: PanelField[] = [];
  const chrome: PanelField[] = [];
  const last: PanelField[] = [];
  for (const field of visibleFields(fields, audience)) {
    if (field.key === "section" && field.def.kind === "group") chrome.push(...visibleFields(field.def.fields, audience, "section"));
    else if (field.def.kind === "tune") last.push(field);
    else own.push(field);
  }
  const panel: Panel = { content: [], layout: [], style: [], advanced: [] };
  for (const field of [...own, ...chrome, ...last]) panel[field.def.meta.group ?? "content"].push(field);
  return panel;
}

/** Every editable path, list items written as `items[].title`. */
export function panelPaths(fields: PanelField[], audience: Audience): string[] {
  return fields.flatMap(({ path, def }) => {
    if (def.kind === "group") return panelPaths(visibleFields(def.fields, audience, path), audience);
    if (def.kind === "list") return [path, ...panelPaths(visibleFields(def.item, audience, `${path}[]`), audience)];
    return [path];
  });
}

/** Text fields whose lines are broken by hand. The breaks belong to the exact words, so other words lose them. */
export function fixedLineTexts(fields: FieldMap, props: unknown, prefix = ""): PanelField[] {
  const values = (props ?? {}) as Record<string, unknown>;
  return Object.entries(fields).flatMap(([key, def]): PanelField[] => {
    if (def.kind === "group") return fixedLineTexts(def.fields, values[key], `${prefix}${key}.`);
    if (def.kind !== "breaks") return [];
    const text = fields[def.of];
    return text && lineBreaks(String(values[def.of] ?? ""), values[key] as BreaksValue | undefined).length ? [{ key: def.of, path: `${prefix}${def.of}`, def: text }] : [];
  });
}

// -------------------------------------------------------------- changed ---

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

const emptyMedia = (m: MediaValue | null | undefined) => !m?.url && !m?.assetId;
const plainLink = (l: LinkValue | undefined) => ({ kind: l?.kind ?? "url", value: l?.value ?? "", arg: l?.arg || undefined, newTab: l?.newTab || undefined });

/** Whether a value differs from what the block starts with. Slots are content, never a setting. */
export function isChanged(def: AnyFieldDef, value: unknown, base: unknown): boolean {
  if (value === undefined) return false;
  switch (def.kind) {
    case "slot":
      return false;
    case "group":
      return Object.entries(def.fields as FieldMap).some(([key, d]) => isChanged(d, getPath(value, key), getPath(base, key) ?? d.default));
    case "list": {
      if (!Array.isArray(value)) return false;
      const from = Array.isArray(base) ? base : [];
      return (
        value.length !== from.length ||
        value.some((item, i) => Object.entries(def.item as FieldMap).some(([key, d]) => isChanged(d, getPath(item, key), getPath(from[i], key) ?? d.default)))
      );
    }
    case "responsive": {
      const own = value as Record<string, unknown>;
      const from = (base ?? def.default) as Record<string, unknown>;
      return Object.keys({ ...own, ...from }).some((bp) => (own[bp] === undefined ? from[bp] !== undefined : from[bp] === undefined || isChanged(def.inner, own[bp], from[bp])));
    }
    case "media": {
      const m = value as MediaValue | null;
      const b = base as MediaValue | null;
      return emptyMedia(m) && emptyMedia(b) ? false : !same(m, b);
    }
    case "link":
      return !same(plainLink(value as LinkValue), plainLink(base as LinkValue | undefined));
    case "tune":
      return isTuned(value);
    case "css":
      return typeof value === "string" && value.trim() !== "";
    case "decor":
      return ((value as DecorValue)?.preset ?? "") !== ((base as DecorValue | undefined)?.preset ?? "");
    case "breaks":
      return ((value as BreaksValue)?.ranges ?? []).some((r) => Object.values(r.at).some((at) => at?.length));
    default:
      return !same(value, base);
  }
}

// ------------------------------------------------------------ summaries ---

export type SummaryContext = {
  theme: Theme | undefined;
  breakpoint: Breakpoint;
  audience: Audience;
  /** Translated words for values that have no label of their own. */
  words: { off: (label: string) => string; items: (count: number) => string };
};

const SUMMARY_PARTS = 4;

export const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** Copy without the `*accent*` and `[line]` marks some headings are typed with. */
const plainCopy = (text: string) => plainText(text).replace(/\*([^*]+)\*/g, (_, marked: string) => marked.replace(/[[\]]/g, ""));

const named = (list: readonly { id: string; name: string }[] | undefined, id: unknown) => list?.find((x) => x.id === id)?.name ?? String(id);
const words = (value: unknown) => {
  const text = String(value).replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function valueText(def: AnyFieldDef, value: unknown, ctx: SummaryContext): string {
  if (value === undefined || value === null || value === "") return "";
  switch (def.kind) {
    case "text":
    case "richtext":
      return typeof value === "string" ? plainCopy(value) : "";
    case "number":
      return `${value}${def.unit ? (def.unit === "%" ? "%" : ` ${def.unit}`) : ""}`;
    case "duration":
      return `${value} ms`;
    case "toggle":
      return value ? def.meta.label : ctx.words.off(def.meta.label);
    case "select":
      return def.options.find((o: { value: string }) => o.value === value)?.label ?? String(value);
    case "anchor":
    case "fontRole":
    case "emphasis":
      return words(value);
    case "scheme":
      return named(ctx.theme?.schemes, value);
    case "token":
      return named(ctx.theme?.palette, value);
    case "buttonStyle":
      return named(ctx.theme?.buttons, value);
    case "preset":
      return value === "none" ? "" : named(presetList(def.preset, ctx.theme), value);
    case "decor":
      return (value as DecorValue).preset ? named(ctx.theme?.decor, (value as DecorValue).preset) : "";
    case "media": {
      const m = value as MediaValue;
      return emptyMedia(m) ? "" : m.alt || def.meta.label;
    }
    case "link":
      return (value as LinkValue).value;
    case "responsive":
      return isResponsive(value) ? valueText(def.inner, valueAt(value, ctx.breakpoint), ctx) : "";
    case "group":
      return "";
    case "list":
      return Array.isArray(value) && value.length ? ctx.words.items(value.length) : "";
    case "length": {
      const length = value as LengthValue;
      return "px" in length ? `${length.px} px` : length.step;
    }
    case "step":
    case "icon":
    case "anchorId":
      return String(value);
    default:
      return "";
  }
}

/** One line for a collapsed group: its copy, then whatever was changed. */
export function groupSummary(fields: FieldMap, value: unknown, base: unknown, ctx: SummaryContext): string {
  const parts: string[] = [];
  const add = (map: FieldMap, v: unknown, b: unknown) => {
    for (const { key, def } of visibleFields(map, ctx.audience)) {
      const own = getPath(v, key);
      const from = getPath(b, key) ?? def.default;
      if (def.kind === "group") add(def.fields, own, from);
      else if (def.kind === "text" || def.kind === "richtext" || isChanged(def, own, from)) parts.push(valueText(def, own, ctx));
    }
  };
  add(fields, value, base);
  return parts.filter(Boolean).slice(0, SUMMARY_PARTS).join(", ");
}

/** The line that stands for one list item; "" when nothing in it can name it. */
export function itemSummary(item: FieldMap, summary: string | undefined, value: unknown, ctx: SummaryContext): string {
  const keys = summary ? [summary] : Object.keys(item).filter((k) => item[k]!.kind === "text");
  for (const key of keys) {
    const def = item[key];
    const text = def ? valueText(def, getPath(value, key), ctx) : "";
    if (text) return text;
  }
  return "";
}

// --------------------------------------------------------------- search ---

export type PanelRow = PanelField & { tab: FieldGroup; crumbs: string[] };

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const spaced = (key: string) => key.replace(/([a-z\d])([A-Z])/g, "$1 $2");

export type PanelFilter = {
  query: string;
  changedOnly: boolean;
  audience: Audience;
  props: unknown;
  base: unknown;
  /** Extra words a field answers to, for controls that hold several values (Fine-tune). */
  alias?: (def: AnyFieldDef) => string[];
};

/** Flat result of the search box and the changed-only switch, over every tab. */
export function filterPanel(panel: Panel, filter: PanelFilter): PanelRow[] {
  const query = fold(filter.query);
  // The key counts too: "radius" finds the field labelled Corners.
  const names = ({ key, def }: PanelField) => [def.meta.label, spaced(key), ...(filter.alias?.(def) ?? [])];
  const matches = (field: PanelField) => !query || names(field).some((n) => fold(n).includes(query));
  const rows: PanelRow[] = [];
  const add = (field: PanelField, tab: FieldGroup, crumbs: string[], parentMatches: boolean) => {
    const { def, path } = field;
    const hit = parentMatches || matches(field);
    if (def.kind === "group") {
      if (query && hit && !filter.changedOnly) rows.push({ ...field, tab, crumbs });
      else for (const inner of visibleFields(def.fields, filter.audience, path)) add(inner, tab, [...crumbs, def.meta.label], Boolean(query) && hit);
      return;
    }
    if (filter.changedOnly && !isChanged(def, getPath(filter.props, path), getPath(filter.base, path) ?? def.default)) return;
    const inItems = def.kind === "list" && panelLabels(def.item, filter.audience).some((n) => fold(n).includes(query));
    if (hit || inItems) rows.push({ ...field, tab, crumbs });
  };
  for (const tab of panelTabs) for (const field of panel[tab]) add(field, tab, [], false);
  return rows;
}

const panelLabels = (fields: FieldMap, audience: Audience): string[] =>
  visibleFields(fields, audience).flatMap(({ key, def }) => [def.meta.label, spaced(key), ...(def.kind === "group" ? panelLabels(def.fields, audience) : def.kind === "list" ? panelLabels(def.item, audience) : [])]);

// -------------------------------------------------------------- outline ---

const NAMING = ["heading", "title", "header.title", "header.heading", "text", "body", "label", "name", "quote"];
const LINE = 60;

/** What the outline writes next to a block's name: its own title, else the first heading inside, else any copy inside. */
export function nodeSummary(node: SlotNode, registry: BlockRegistry): string {
  const own = (n: SlotNode) => {
    for (const path of NAMING) {
      const value = getPath(n.props, path);
      const text = typeof value === "string" ? plainCopy(value) : "";
      if (text) return text;
    }
    return "";
  };
  const inside = (n: SlotNode, depth: number): SlotNode[] => {
    const def = registry.get(n.type);
    if (!def || depth > 4) return [];
    return slotPaths(def.fields, n.props).flatMap((s) => s.content.flatMap((child) => [child, ...inside(child, depth + 1)]));
  };
  let text = own(node);
  if (!text) {
    const children = inside(node, 0);
    text = children.filter((c) => c.type === "Heading").map(own).find(Boolean) ?? children.map(own).find(Boolean) ?? "";
  }
  return text.length > LINE ? `${text.slice(0, LINE - 1).trimEnd()}…` : text;
}

/** Hidden at a canvas width, by Fine-tune or by the section's Visibility group. */
export function isHiddenAt(props: Record<string, unknown>, breakpoint: Breakpoint): boolean {
  if (tuneAt(props.tune as TuneValue | undefined, breakpoint).hide) return true;
  const device = breakpoint === "base" || breakpoint === "sm" ? "mobile" : breakpoint === "md" ? "tablet" : "desktop";
  return getPath(props.section, `hideOn.${device}`) === true;
}
