import { block } from "../../lib/build";
import { pageLink } from "../content";

/** The live site's largest button and its plain arrow links; the theme's `lg` size is 52px high. */
export const actionsCss = `
.qb-button-group { width: 100%; }
.qb-button-group .qb-button { min-height: 56px; padding: 0 32px; line-height: 28px; }
.qb-button-group .qb-button[data-emphasis="soft"] { background: color-mix(in srgb, #8a6b5a 50%, transparent); }
.qb-button-group .qb-button[data-emphasis="link"] { min-height: 24px; padding: 0; border: 0; line-height: 24px; font-weight: 400; text-underline-offset: 4px; color: rgb(92 74 61 / 0.7); }
@media (max-width: 639px) { .qb-button-group:has([data-emphasis="link"]) { flex-direction: column; } }
`;

type Action = { label: string; page: string };
const withoutArrow = (label: string) => label.replace(/\s*→\s*$/, "");

/** One or two large buttons, and a row of arrow links under them. Styled by `actionsCss`. */
export const bigButtons = (buttons: Action[], tune?: Record<string, unknown>) =>
  block("ButtonGroup", { align: "center", gap: "sm", ...(tune ? { tune } : {}) }, buttons.map((b, i) => block("Button", { label: b.label, link: pageLink(b.page), size: "lg", font: "heading", buttonStyle: "solid", ...(i ? { emphasis: "soft" } : {}) })));
export const arrowLinks = (links: Action[], tune?: Record<string, unknown>) =>
  block("ButtonGroup", { align: "center", gap: "sm", ...(tune ? { tune } : {}) }, links.map((l) => block("Button", { label: withoutArrow(l.label), link: pageLink(l.page), emphasis: "link", trail: "arrow", buttonStyle: "plain" })));
