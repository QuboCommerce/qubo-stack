import { breakpointNames, breakpoints, extraFontUrls, fontRoles, type FontRole, type FontUse, type Theme } from "@qubo/stylekit";
import type { CSSProperties, ReactNode } from "react";
import { f, hasOverrides, mapResponsive, valueAt, walkNodes, type BlockRegistry, type DecorValue, type DocumentData, type Responsive } from "../core";
import { stepLeadingVar } from "./shared";

const inherit = (label = "Theme") => ({ value: "inherit", label });
const alphas = ["90", "80", "70", "60", "50"] as const;
const weights = ["200", "300", "400", "500", "600", "700", "800", "900"] as const;

export const breaksHelp = "Choose where lines break, per screen size and language. On the page the breaks step aside while you type; other words start without breaks.";

export const trackingField = (label = "Letter spacing") => f.responsive(f.select([inherit(), "tight", "normal", "wide", "wider", "widest"], { label, default: "inherit", display: "select", group: "style" }));

/** Type settings of one text element, over what its theme role says. */
export const typeFields = {
  weight: f.select([inherit(), ...weights.map((w) => ({ value: w, label: w }))], { label: "Weight", default: "inherit", group: "style" }),
  italic: f.select([inherit(), "on", "off"], { label: "Italic", default: "inherit", group: "style" }),
  tone: f.select(["default", "muted", ...alphas.map((a) => ({ value: a, label: `${a}%` }))], { label: "Tone", default: "default", group: "style" }),
  shadow: f.preset("textShadow", { label: "Text shadow" }),
  tracking: trackingField(),
  leading: f.select([inherit(), "tight", "snug", "normal", "relaxed"], { label: "Line height", default: "inherit", group: "style" }),
};

const trackings: Record<string, string> = { tight: "-0.025em", normal: "0em", wide: "0.025em", wider: "0.05em", widest: "0.1em" };
const leadings: Record<string, string> = { tight: "1.25", snug: "1.375", normal: "1.5", relaxed: "1.625" };

/** Class and variables for a `trackingField`. A width left on the theme gets neither, so the text keeps what its role or rule says. */
export function trackingStyle(tracking: Responsive<string>): { className?: string; style: CSSProperties } {
  if (!hasOverrides(tracking)) {
    const value = trackings[tracking.base];
    return value ? { className: "qb-t-tracking", style: { "--qb-t-tracking": value } as CSSProperties } : { style: {} };
  }
  const set = breakpointNames.flatMap((bp) => {
    const value = trackings[valueAt(tracking, bp)];
    return value ? [[bp, value] as const] : [];
  });
  return {
    ...(set.length ? { className: set.map(([bp]) => `qb-t-tracking-${bp}`).join(" ") } : {}),
    style: Object.fromEntries(set.map(([bp, value]) => [`--qb-t-tracking-${bp}`, value])) as CSSProperties,
  };
}

/** The line height the theme gives a type step; nothing for a theme that sets none. */
export const stepLeading = (size: Responsive<string | number>, theme: Theme | undefined): { leading?: Responsive<string | undefined> } =>
  Object.values(theme?.typeset.scale.steps ?? {}).some((step) => step?.lineHeight) ? { leading: mapResponsive(size, stepLeadingVar) } : {};

type TypeValues = { [K in keyof typeof typeFields]: (typeof typeFields)[K]["default"] };

/** Class, variables and attribute for `typeFields`. Nothing at all while every field is left on the theme. */
export function typeStyle({ weight, italic, tone, shadow, tracking, leading }: TypeValues) {
  const set: [string, string | undefined][] = [
    ["weight", weight === "inherit" ? undefined : weight],
    ["style", italic === "on" ? "italic" : italic === "off" ? "normal" : undefined],
    ["tone", tone === "default" || tone === "muted" ? undefined : `${tone}%`],
    ["leading", leadings[leading]],
  ];
  const on = set.filter(([, v]) => v !== undefined);
  const spaced = trackingStyle(tracking);
  return {
    className: [tone === "muted" && "qb-muted", ...on.map(([k]) => `qb-t-${k}`), spaced.className].filter(Boolean).join(" ") || undefined,
    style: { ...Object.fromEntries(on.map(([k, v]) => [`--qb-t-${k}`, v])), ...spaced.style } as CSSProperties,
    attributes: shadow ? { "data-text-shadow": shadow } : {},
  };
}

/** Media range of exactly one breakpoint: a break does not reach up, the list on the `<br>` already did. */
const only = (i: number) => {
  const next = breakpointNames[i + 1];
  const from = i ? `(min-width: ${breakpoints[breakpointNames[i]!]}px)` : "";
  const to = next ? `(max-width: ${breakpoints[next] - 0.02}px)` : "";
  return [from, to].filter(Boolean).join(" and ");
};

/** Doubled class: these are choices on the element, so they win over a block's own rules but not over inline CSS. */
export const typeCss = `
/* ---- type settings and composed lines ------------------------------------ */
.qb-t-weight.qb-t-weight { font-weight: var(--qb-t-weight); }
.qb-t-style.qb-t-style { font-style: var(--qb-t-style); }
.qb-t-tracking.qb-t-tracking { letter-spacing: var(--qb-t-tracking); }
${breakpointNames.map((bp, i) => `@media ${only(i)} { .qb-t-tracking-${bp}.qb-t-tracking-${bp} { letter-spacing: var(--qb-t-tracking-${bp}); } }`).join("\n")}
.qb-t-leading.qb-t-leading { line-height: var(--qb-t-leading); }
/* currentColor here is the inherited text colour, so the tone follows the scheme and light text on photos. */
.qb-t-tone.qb-t-tone.qb-t-tone { color: color-mix(in oklab, currentColor var(--qb-t-tone), transparent); }
.qb-heading.qb-muted { color: var(--qb-text-muted); }
.qb-eyebrow.qb-muted { color: var(--qb-text-muted); }
.qb-br { display: none; }
${breakpointNames.map((bp, i) => `@media ${only(i)} { .qb-br[data-bp~="${bp}"] { display: inline; } [data-lines~="${bp}"] { text-wrap: wrap; } }`).join("\n")}
/* Editor only: the editable text lies invisible over its composed lines until it has focus. */
.qb-lines { display: block; position: relative; }
.qb-lines:not(:focus-within) > .qb-lines-edit:not(:last-child) { position: absolute; inset: 0; overflow: hidden; opacity: 0; }
.qb-lines:not(:focus-within) > .qb-lines-edit:not(:last-child) > * { display: block; height: 100%; }
.qb-lines:focus-within > .qb-lines-shown { display: none; }
/* ---- end of type settings ------------------------------------------------ */
`;

const isRole = (v: unknown): v is FontRole => (fontRoles as readonly unknown[]).includes(v);

/** Font cuts the elements of a document ask for on top of the theme's own. */
export function documentFontUses(data: DocumentData | null | undefined, registry: BlockRegistry, theme: Theme): FontUse[] {
  const out: FontUse[] = [];
  if (!Array.isArray(data?.content)) return out;
  walkNodes(data, registry, ({ node }) => {
    const p = node.props ?? {};
    const role = node.type === "Heading" ? (p.font ?? "heading") : node.type === "Text" ? "body" : node.type === "Eyebrow" ? "accent" : null;
    if (isRole(role)) {
      const base = theme.typeset.roles[role];
      const weight = Number(p.weight) || base.weight;
      const italic = p.italic === "on" || (p.italic !== "off" && base.style === "italic");
      const marked = node.type === "Heading" && theme.decor.some((d) => d.kind === "italic" && d.id === (p.decor as DecorValue | undefined)?.preset);
      if (weight !== base.weight || italic) out.push({ role, weight, italic });
      if (marked && !italic) out.push({ role, weight, italic: true });
    } else if (node.type === "SiteHeader" && Number(p.linkWeight)) {
      out.push({ role: "body", weight: Number(p.linkWeight), italic: false });
    } else if (node.type === "Button" && isRole(p.font)) {
      const style = theme.buttons.find((b) => b.id === p.buttonStyle) ?? theme.buttons[0];
      if (style) out.push({ role: p.font, weight: style.weight, italic: theme.typeset.roles[p.font].style === "italic" });
    }
  });
  return out;
}

/** Stylesheets for the Google font cuts these documents use and the theme does not load. */
export function DocumentFonts({ theme, data, registry }: { theme: Theme; data: (DocumentData | null | undefined)[]; registry: BlockRegistry }): ReactNode {
  const uses = data.flatMap((d) => documentFontUses(d, registry, theme));
  return extraFontUrls(theme, uses).map((href) => <link key={href} rel="stylesheet" href={href} />);
}
