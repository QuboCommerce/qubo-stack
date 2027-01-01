import { block } from "../../lib/build";
import { pageLink } from "../content";

type Action = { label: string; page: string };
const withoutArrow = (label: string) => label.replace(/\s*→\s*$/, "");

/** One or two large buttons; the second is quieter. */
export const bigButtons = (buttons: Action[], tune?: Record<string, unknown>) =>
  block("ButtonGroup", { align: "center", gap: "sm", ...(tune ? { tune } : {}) }, buttons.map((b, i) => block("Button", { label: b.label, link: pageLink(b.page), size: "2xl", font: "heading", buttonStyle: "solid", ...(i ? { emphasis: "soft" } : {}) })));

/** A button style has at least 4px above and below; the margins bring these links back to one line of text. */
const oneLine = { base: { mt: -2, mb: -1.2 } };

/** Arrow links under the buttons, below each other on phones. */
export const arrowLinks = (links: Action[], tune: { base: Record<string, unknown> } & Record<string, Record<string, unknown>> = { base: {} }) =>
  block(
    "ButtonGroup",
    { align: "center", gap: "sm", stackOnMobile: true, tune: { ...tune, base: { opacity: 0.7, ...tune.base } } },
    links.map((l) => block("Button", { label: withoutArrow(l.label), link: pageLink(l.page), emphasis: "link", trail: "arrow", buttonStyle: "text", tune: oneLine })),
  );
