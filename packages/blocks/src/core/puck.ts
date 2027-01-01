import type { Config, Field, Fields, RichtextField } from "@puckeditor/core";
import type { Theme } from "@qubo/stylekit";
import { breakpointNames, breakpoints, buttonEmphases, easingPresets, fontRoles } from "@qubo/stylekit";
import type { Capability } from "./context";
import { blockCategories, type BlockDefinition, type BlockRegistry } from "./define";
import { anchorPoints, defaultsOf, linkKinds, type AnyFieldDef, type FieldMap, type PresetKind } from "./fields";
import { iconNames } from "../library/icons";

export type EditorFieldContext = {
  theme?: Theme;
  /** `builder` sees builder-only fields (art, locks…). */
  audience: "merchant" | "builder";
  /** Toolbars of the rich text editor, in the settings panel and on the canvas. */
  richtext?: Pick<RichtextField, "renderMenu" | "renderInlineMenu">;
};

const opt = (value: string, label: string) => ({ value, label });

/**
 * Links in rich text carry only what the author chose (Puck's default forces a new tab and
 * `nofollow` on every link), and may point at a page or product of the site by name.
 */
const richtextOptions = {
  link: {
    openOnClick: false,
    HTMLAttributes: { target: null, rel: null, class: null },
    isAllowedUri: (url: string, ctx: { defaultValidate: (url: string) => boolean }) => /^(page|product):/i.test(url) || Boolean(ctx.defaultValidate(url)),
  },
};

export function presetList(kind: PresetKind, theme: Theme | undefined): { id: string; name: string }[] {
  if (!theme) return [];
  switch (kind) {
    case "gradient":
      return theme.surfaces.gradients;
    case "surface":
      return theme.surfaces.presets;
    case "decor":
      return theme.decor;
    case "effect":
      return theme.effects.presets;
    case "transition":
      return theme.motion.transitions;
    case "textShadow":
      return theme.shape.textShadows;
    case "shadow":
      return theme.shape.shadows;
  }
}

/** The leading choices of a preset picker, before the theme's presets. */
export function presetEmptyOptions(empty: "none" | "inherit" | "theme"): { value: string; label: string }[] {
  if (empty === "theme") return [{ value: "", label: "Theme default" }, { value: "none", label: "None" }];
  return [{ value: "", label: empty === "inherit" ? "Inherit" : "None" }];
}

const presetOptions = (kind: PresetKind, theme: Theme | undefined) => presetList(kind, theme).map((p) => opt(p.id, p.name));

/**
 * A plain Puck editor per field. The Studio draws its own panel (`panel.ts`) and only takes rich
 * text from here; the rest keeps Puck's canvas editing working and a bare Puck usable.
 */
function editorField(def: AnyFieldDef, ctx: EditorFieldContext): Field {
  const label = def.meta.label;
  switch (def.kind) {
    case "text":
      return { type: def.multiline ? "textarea" : "text", label, contentEditable: def.inline, ...(def.meta.placeholder ? { placeholder: def.meta.placeholder } : {}) };
    case "richtext":
      return { type: "richtext", label, contentEditable: true, options: richtextOptions, ...ctx.richtext } as Field;
    case "number":
      return { type: "number", label: def.unit ? `${label} (${def.unit})` : label, ...(def.min !== undefined ? { min: def.min } : {}), ...(def.max !== undefined ? { max: def.max } : {}), ...(def.step !== undefined ? { step: def.step } : {}) };
    case "toggle":
      return { type: "radio", label, options: [{ label: "On", value: true }, { label: "Off", value: false }] };
    case "select":
      return { type: def.display === "select" ? "select" : "radio", label, options: def.options.map((o) => opt(o.value, o.label)) };
    case "step":
      return { type: "select", label, options: def.steps.map((s) => opt(s, def.scale === "type" ? `Step ${s}` : s)) };
    case "anchor":
      return { type: "select", label, options: anchorPoints.map((a) => opt(a, a.replace("-", " "))) };
    case "scheme":
      return { type: "select", label, options: [opt("", "Inherit"), ...(ctx.theme?.schemes ?? []).map((s) => opt(s.id, s.name))] };
    case "token":
      return { type: "select", label, options: [opt("", "None"), ...(ctx.theme?.palette ?? []).map((t) => opt(t.id, t.name))] };
    case "fontRole":
      return { type: "select", label, options: fontRoles.map((r) => opt(r, r)) };
    case "buttonStyle":
      return { type: "select", label, options: [opt("", "Theme default"), ...(ctx.theme?.buttons ?? []).map((b) => opt(b.id, b.name))] };
    case "emphasis":
      return { type: "select", label, options: buttonEmphases.map((e) => opt(e, e)) };
    case "decor":
      return {
        type: "object",
        label,
        objectFields: {
          preset: { type: "select", label: "Style", options: [opt("", "None"), ...(ctx.theme?.decor ?? []).map((d) => opt(d.id, d.name))] },
          match: { type: "text", label: "Words" },
        },
      } as Field;
    case "duration":
      return { type: "number", label: `${label} (ms)`, min: def.min, max: def.max, step: 50 };
    case "easing":
      return { type: "select", label, options: [opt("", "Theme easing"), ...Object.entries(easingPresets).map(([name, value]) => opt(value, name))] };
    case "preset":
      return { type: "select", label, options: [...presetEmptyOptions(def.empty).map((o) => opt(o.value, o.label)), ...presetOptions(def.preset, ctx.theme)] };
    case "icon":
      return {
        type: "select",
        label,
        options: [
          opt("", "None"),
          ...(ctx.theme?.brand.glyphs ?? []).map((g) => opt(`glyph:${g.id}`, `${g.name} (brand)`)),
          ...iconNames.map((n) => opt(n, n)),
        ],
      };
    case "anchorId":
      return { type: "text", label };
    case "media":
      return {
        type: "object",
        label,
        objectFields: { url: { type: "text", label: "URL" }, alt: { type: "text", label: "Alt text" } },
      };
    case "link":
      return {
        type: "object",
        label,
        objectFields: {
          kind: { type: "select", label: "Type", options: linkKinds.map((k) => opt(k, k)) },
          value: { type: "text", label: "Target" },
          arg: { type: "text", label: "Message or text" },
          newTab: { type: "radio", label: "New tab", options: [{ label: "Yes", value: true }, { label: "No", value: false }] },
        },
      };
    case "slot":
      return { type: "slot", label, ...(def.allow ? { allow: def.allow } : {}), ...(def.disallow ? { disallow: def.disallow } : {}) };
    case "list": {
      const summary = def.summary;
      return {
        type: "array",
        label,
        arrayFields: toPuckFields(def.item, "editor", ctx),
        defaultItemProps: defaultsOf(def.item),
        getItemSummary: (item: Record<string, unknown>, i?: number) =>
          (summary && typeof item[summary] === "string" && (item[summary] as string)) || `${def.itemLabel} ${(i ?? 0) + 1}`,
        ...(def.min !== undefined ? { min: def.min } : {}),
        ...(def.max !== undefined ? { max: def.max } : {}),
      } as Field;
    }
    case "length":
    case "breaks":
    case "tune":
      return { type: "custom", label, render: () => null as never } as Field;
    case "css":
      return { type: "textarea", label };
    case "group":
      return { type: "object", label, objectFields: toPuckFields(def.fields, "editor", ctx) };
    case "responsive":
      return {
        type: "object",
        label,
        objectFields: Object.fromEntries(
          breakpointNames.map((bp) => [bp, { ...editorField(def.inner, ctx), label: bp === "base" ? "All widths" : `From ${breakpoints[bp]}px` }]),
        ),
      } as Field;
  }
}

/** Only what Puck's renderer needs: slots, richtext and their containers. */
function renderField(def: AnyFieldDef): Field | null {
  switch (def.kind) {
    case "slot":
      return { type: "slot" };
    case "richtext":
      return { type: "richtext", options: richtextOptions } as Field;
    case "list": {
      const inner = structuralFields(def.item);
      return inner ? { type: "array", arrayFields: inner } : null;
    }
    case "group": {
      const inner = structuralFields(def.fields);
      return inner ? { type: "object", objectFields: inner } : null;
    }
    default:
      return null;
  }
}

function structuralFields(fields: FieldMap): Fields | null {
  const out: Fields = {};
  for (const [key, def] of Object.entries(fields)) {
    const field = renderField(def);
    if (field) out[key] = field;
  }
  return Object.keys(out).length ? out : null;
}

export function toPuckFields(fields: FieldMap, mode: "editor" | "render", ctx: EditorFieldContext = { audience: "merchant" }): Fields {
  if (mode === "render") return structuralFields(fields) ?? {};
  const out: Fields = {};
  const order: Record<string, number> = { content: 0, layout: 1, style: 2, advanced: 3 };
  const entries = Object.entries(fields)
    .filter(([, def]) => ctx.audience === "builder" || def.meta.audience !== "builder")
    .sort(([, a], [, b]) => (order[a.meta.group ?? "content"] ?? 0) - (order[b.meta.group ?? "content"] ?? 0));
  for (const [key, def] of entries) out[key] = editorField(def, ctx);
  return out;
}

export type PuckConfigOptions = {
  mode: "editor" | "render";
  capabilities?: readonly Capability[];
  fieldContext?: EditorFieldContext;
  root?: Config["root"];
};

export function toPuckConfig(registry: BlockRegistry, opts: PuckConfigOptions): Config {
  const defs = opts.mode === "editor" && opts.capabilities ? registry.list({ capabilities: opts.capabilities }) : registry.list();
  const components: Config["components"] = {};
  for (const def of defs) components[def.name] = componentConfig(def, opts);
  const categories: NonNullable<Config["categories"]> = {};
  for (const [key, title] of Object.entries(blockCategories)) {
    const names = defs.filter((d) => d.category === key).map((d) => d.name);
    if (names.length) categories[key] = { title, components: names, defaultExpanded: key !== "layout" };
  }
  return { components, categories, ...(opts.root ? { root: opts.root } : {}) } as Config;
}

function componentConfig(def: BlockDefinition, opts: PuckConfigOptions) {
  const fieldCtx = opts.fieldContext ?? { audience: "merchant" as const };
  return {
    label: def.label,
    fields: toPuckFields(def.fields, opts.mode, fieldCtx),
    defaultProps: structuredClone(def.defaults),
    metadata: { block: { name: def.name, kind: def.kind, category: def.category, description: def.description, version: def.version } },
    // Locked sections (builder setting) can't be moved/deleted by merchants.
    resolvePermissions: (data: { props: Record<string, unknown> }) => {
      const locked = (data.props?.section as { locked?: boolean } | undefined)?.locked;
      return locked && fieldCtx.audience !== "builder" ? { delete: false, drag: false, duplicate: false } : {};
    },
    // No wrapper element in the editor: the block's own root is the layout item, as on the storefront.
    inline: true,
    render: def.component as (props: Record<string, unknown>) => React.JSX.Element,
  };
}
