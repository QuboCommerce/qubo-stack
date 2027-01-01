import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { pageLink } from "../content";
import { pageCopy } from "../copy";
import { toDocument } from "../document";
import { contactSection } from "./contact-section";
import { legalText, legalDocuments, legalTab } from "./legal-documents";
import { copyText, lead, px, title } from "./treatment-parts";

/**
 * A text has no field for the space between its paragraphs, the indent of a list or a line above its titles, and these documents are long. The tiles of the tabs have no field for their font, height or colours, and the opened tab is no card.
 * The margin above the first section of a page moves the brown canvas down with it, unless the section is an inline block.
 */
const documentsCss = `
display: inline-block; width: 100%; vertical-align: top;
> .qb-container { padding-inline: 16px !important; }
.qb-tabs-bar { margin-bottom: 32px; }
.qb-tabs-bar > [role="tablist"][role="tablist"] { gap: 12px; }
.qb-tabs-bar > [role="tablist"] > [role="tab"] { min-height: 79px; padding: 16px; border-color: rgb(92 74 61 / 0.15); background: rgb(250 241 226 / 0.5); color: rgb(92 74 61 / 0.7); font: 500 12px/15px var(--qb-font-heading); }
.qb-tabs-bar > [role="tablist"] > [role="tab"][aria-selected="true"] { border-color: #a27960; background: rgb(162 121 96 / 0.1); color: #5c4a3d; box-shadow: var(--qb-shadow-md); }
.qb-tabs-bar [role="tab"] :is(svg, .qb-glyph) { width: 20px; height: 20px; }
.qb-tabs-bar [aria-selected="true"] :is(svg, .qb-glyph) { color: #a27960; }
@media (min-width: 768px) { .qb-tabs-bar > [role="tablist"][role="tablist"] { gap: 16px; } .qb-tabs-bar > [role="tablist"] > [role="tab"] { min-height: 93.5px; padding: 20px; font-size: 14px; line-height: 17.5px; } .qb-tabs-bar [role="tab"] :is(svg, .qb-glyph) { width: 24px; height: 24px; } }
.qb-tabs-panel { text-align: start; padding: 24px; border: 1px solid rgb(204 180 162 / 0.2); border-radius: 16px; background: #f9f3ea; box-shadow: var(--qb-shadow-lg); }
.qb-tabs-panel > .qb-stack { gap: 12px !important; }
.qb-tabs-panel .qb-prose > * + *, .qb-tabs-panel .rich-text > * + * { margin-top: 12px; }
.qb-tabs-panel :is(ul, ol) { padding-inline-start: 24px; }
.qb-tabs-panel li + li { margin-top: 4px; }
.qb-tabs-panel .rich-text > p:has(+ ol) { margin-top: 16px; }
.qb-tabs-panel .rich-text > h2 { font-size: 18px; line-height: 28px; font-weight: 600; }
.qb-tabs-panel .rich-text > h2:not(:first-child) { margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--qb-border); }
.qb-divider ~ .qb-prose ~ .qb-prose > .rich-text > h2:first-child { margin-top: 12px; padding-top: 24px; border-top: 1px solid var(--qb-border); }
.qb-grid .rich-text > p:first-child { color: rgb(92 74 61 / 0.6); font-size: 14px; font-weight: 400; line-height: 20px; }
.qb-grid .rich-text > p + p { margin-top: 0 !important; }
.qb-tabs-panel .qb-callout p + p { margin-top: 4px; font-size: 14px; line-height: 20px; }
@media (min-width: 768px) { > .qb-container { padding-inline: 24px !important; } .qb-tabs-panel { padding: 32px; } .qb-tabs-panel .rich-text > h2 { font-size: 20px; } }
`;

export async function consultGuidelines(): Promise<DocumentData> {
  const page = await pageCopy("consult-guidelines");
  const copy = page("documents");
  const cta = page("cta");
  const documents = await legalDocuments();
  const [first] = documents;
  const updated = copy.all("p").find((t) => t.endsWith(first!.lastUpdated!))!.slice(0, -first!.lastUpdated!.length);
  const plain = { scheme: "cream", shape: "band", width: "full", entrance: "none" };
  const button = (label: string, slug: string, fields: Record<string, unknown> = {}) => block("Button", { label, link: pageLink(slug), size: "xl", font: "heading", buttonStyle: "solid", ...fields });
  return toDocument("lume-consult-guidelines", [
    section("Section", { align: "top", gap: "none", section: { ...plain, spacingTop: { base: "md", md: "lg-xl" }, spacingBottom: { base: "md", md: "lg-xl" }, anchorId: "documents", background: { surface: "waves-subtle-top" } }, tune: { base: { mt: 96 }, lg: { mt: 80 }, xl: { mt: 104 } }, css: documentsCss }, [
      title(copy.text("h1"), { level: "h1", size: { base: 4, md: 5, lg: 6 }, weight: "700", tone: "80", align: "center", mb: 12 }),
      lead(copy.text("p"), { size: { base: "-1", md: "0" }, tone: "60", tune: { base: { maxWidth: px(672), mb: 32 }, md: { mb: 48 } } }),
      block("Tabs", { style: "tiles", align: "center", columns: { base: 2, md: 3 }, tabs: documents.map(legalTab), tune: { base: { maxWidth: px(1024) } } }, Object.fromEntries(await Promise.all(documents.map(async (d, i) => [`tabs.${i}.content`, await legalText(d, updated)] as const)))),
    ]),
    section("Section", { align: "top", gap: "md", section: { ...plain, spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, anchorId: "cta" } }, [
      copyText(cta.text("p"), { align: "center", leading: "normal", tone: "80", tune: { base: { ml: 24, mr: 24, maxWidth: px(512) } } }),
      block("Stack", { direction: { base: "column", sm: "row" }, gap: "sm", align: "center" }, [
        button(cta.text("button"), "booking", { tune: { base: { minWidth: px(156) } } }),
        button(cta.text("button", 1), "contact", { emphasis: "soft", tune: { base: { minWidth: px(165) } } }),
      ]),
    ]),
    await contactSection("consult-guidelines", { top: 0 }),
  ]);
}
