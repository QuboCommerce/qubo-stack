import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { pageLink } from "../content";
import { paragraph, pageCopy } from "../copy";
import { toDocument } from "../document";
import { contactSection } from "./contact-section";
import { legalDocuments, legalTab } from "./legal-documents";

/** The panel starts under the header, on the canvas. Its title and intro are as pale as the live waves make them. */
const panelCss = `
display: inline-block;
width: 100%;
vertical-align: top;
margin-top: 96px;
border-radius: 0;
padding: 24px 16px;
> .qb-container { max-width: 1024px; }
> .qb-container > .qb-stack > .qb-heading { color: #7f7063; line-height: 1.2; margin-bottom: -4px; }
> .qb-container > .qb-stack > .qb-prose { max-width: 672px; color: #a39588; line-height: 20px; margin-bottom: 16px; }
@media (min-width: 768px) {
  padding: 40px 24px;
  > .qb-container > .qb-stack > .qb-heading { line-height: 40px; }
  > .qb-container > .qb-stack > .qb-prose { line-height: 24px; margin-bottom: 32px; }
}
@media (min-width: 1024px) {
  margin-top: 80px;
  > .qb-container > .qb-stack > .qb-heading { line-height: 48px; }
}
@media (min-width: 1280px) { margin-top: 104px; }
`;

/** Tabs as a grid of tiles, each document on a card, and rules between its articles: `Tabs` and `Text` have no fields for these. */
const tabsCss = `
--quiet: rgb(92 74 61 / 0.7);
--rule: 1px solid rgb(204 180 162 / 0.5);
.qb-tabs-bar { margin-bottom: 32px; }
.qb-tabs-bar > [role="tablist"] { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; overflow: visible; }
.qb-tabs-bar [role="tab"][role="tab"] { min-height: 79px; padding: 16px; border: 2px solid #ddd2c3; border-radius: 12px; box-shadow: none; background: rgb(250 241 226 / 0.5); color: #8b7b6e; font: 500 12px/15px var(--qb-font-heading); }
.qb-tabs-bar [role="tab"][aria-selected="true"][aria-selected="true"] { border-color: #a27960; background: rgb(162 121 96 / 0.1); color: #5c4a3d; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1); }
.qb-tabs-panel { text-align: left; padding: 24px 24px 25px; border: 1px solid rgb(204 180 162 / 0.2); border-radius: 16px; background: #f9f3ea; box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); }
.qb-tabs-panel > .qb-stack { gap: 12px !important; }
.qb-tabs-panel .qb-heading { line-height: 32px; margin-bottom: -4px; }
.qb-tabs-panel .qb-prose * { text-wrap: wrap; }
.qb-tabs-panel .qb-prose { color: rgb(92 74 61 / 0.9); }
.qb-tabs-panel .qb-heading + .qb-prose { color: var(--quiet); line-height: 20px; }
.qb-tabs-panel .qb-heading + .qb-prose + .qb-prose:not(.qb-t-leading) { margin-top: -4px; color: rgb(92 74 61 / 0.5); line-height: 16px; }
.qb-tabs-panel .qb-prose:not(.qb-t-leading) + .qb-t-leading { margin-top: 20px; padding-top: 32px; border-top: var(--rule); }
.qb-tabs-panel .qb-t-leading + .qb-prose + .qb-t-leading { margin: 0; padding: 0; border: 0; }
.qb-tabs-panel .qb-t-leading + .qb-prose:not(.qb-t-leading) { line-height: 20px; }
.qb-tabs-panel .qb-t-leading:last-child .rich-text::after { content: ""; display: block; height: 24px; margin-top: 24px; border-top: var(--rule); }
.qb-prose h2 { font-size: 18px; line-height: 28px; font-weight: 600; }
.qb-prose .rich-text > * + * { margin-top: 12px; }
.qb-prose .rich-text > h2:not(:first-child) { margin-top: 24px; padding-top: 24px; border-top: var(--rule); }
.qb-prose :is(ul, ol) { padding-inline-start: 24px; }
.qb-prose li + li { margin-top: 4px; }
.qb-prose .rich-text > p:has(+ ol) { margin-top: 16px; }
.qb-prose p:has(> em:only-child) { font-size: 14px; line-height: 20px; }
.qb-prose .rich-text > blockquote { margin-top: 16px; padding: 16px; border: 0; border-radius: 12px; background: rgb(221 205 188 / 0.3); font-style: normal; }
blockquote > * + * { margin-top: 4px; }
blockquote > p:first-child { font-weight: 500; }
blockquote > p:first-child + p { margin-top: 8px; }
:is(blockquote > p + p, blockquote > h2 ~ p, blockquote + blockquote:last-child > p:only-child) { color: var(--quiet); font-size: 14px; line-height: 20px; }
.qb-prose .rich-text > blockquote:first-child { margin-top: 0; }
.qb-prose .rich-text > blockquote:first-child + h2 { margin-top: 12px; border: 0; }
.rich-text > blockquote:first-child > :is(p:first-child, p:first-child + p) { font: inherit; color: inherit; }
blockquote > h2 ~ p { margin-top: 12px; }
blockquote > h2 ~ p strong { color: #5c4a3d; font-size: 16px; line-height: 24px; font-weight: 500; }
blockquote + blockquote:last-child > p:only-child { text-align: center; }
.qb-prose .rich-text:has(> blockquote:first-child > h2)::after { display: none !important; }
.qb-prose a { text-decoration: underline; color: inherit; }
@media (min-width: 768px) {
  .qb-tabs-bar > [role="tablist"] { grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .qb-tabs-bar [role="tab"][role="tab"] { min-height: 93.5px; padding: 20px; font-size: 14px; line-height: 17.5px; }
  .qb-tabs-panel { padding: 32px 32px 33px; }
  .qb-tabs-panel .qb-heading { line-height: 36px; }
  .qb-tabs-panel .qb-heading + .qb-prose { line-height: 24px; }
  .qb-prose h2 { font-size: 20px; }
  .qb-prose .rich-text > blockquote { padding: 20px; }
  blockquote:has(> h2 ~ p:nth-of-type(3)) { display: grid; grid-template-columns: 1fr 1fr; }
  blockquote:has(> h2 ~ p:nth-of-type(3)) > h2 { grid-column: 1 / -1; }
}
`;

/** The live buttons here are 48px high, between the theme's `md` and `lg`. */
const ctaCss = `
.qb-prose { max-width: 512px; color: rgb(92 74 61 / 0.8); }
.qb-prose p { text-wrap: wrap; }
.qb-button-group .qb-button { min-height: 48px; padding: 0 22px; font-size: 16px; line-height: 24px; }
.qb-button-group .qb-button[data-emphasis="soft"] { background: color-mix(in srgb, #8a6b5a 50%, transparent); }
@media (max-width: 639px) { .qb-button-group { flex-direction: column; } }
`;

export async function consultGuidelines(): Promise<DocumentData> {
  const page = await pageCopy("consult-guidelines");
  const copy = page("documents");
  const cta = page("cta");
  const documents = await legalDocuments();
  const [first] = documents;
  const updated = copy.all("p").find((t) => t.endsWith(first!.lastUpdated!))!.slice(0, -first!.lastUpdated!.length);
  const bare = { scheme: "cream", shape: "band", width: "full", entrance: "none" };
  return toDocument("lume-consult-guidelines", [
    section("Section", { align: "top", gap: "sm", section: { ...bare, spacingTop: { base: "md", md: "xl" }, spacingBottom: { base: "md", md: "xl" }, anchorId: "documents", background: { surface: "waves-subtle-top" } }, css: panelCss }, [
      block("Heading", { text: copy.text("h1"), level: "h1", size: { base: "4", md: "5", lg: "6" }, weight: "700", align: "center" }),
      block("Text", { body: paragraph(copy.text("p")), align: "center", size: { base: "-1", md: "0" } }),
      block("Tabs", { css: tabsCss, style: "pills", tabs: await Promise.all(documents.map((d) => legalTab(d, updated))) }),
    ]),
    section("Section", { align: "top", gap: "md", section: { ...bare, spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, anchorId: "cta" }, css: ctaCss }, [
      block("Text", { body: paragraph(cta.text("p")), align: "center" }),
      block("ButtonGroup", { align: "center", gap: "sm" }, [
        block("Button", { label: cta.text("button"), link: pageLink("booking"), size: "lg", font: "heading", buttonStyle: "solid" }),
        block("Button", { label: cta.text("button", 1), link: pageLink("contact"), size: "lg", font: "heading", buttonStyle: "solid", emphasis: "soft" }),
      ]),
    ]),
    await contactSection("consult-guidelines", { top: 0 }),
  ]);
}
