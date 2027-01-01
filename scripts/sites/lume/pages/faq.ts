import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { readJson } from "../content";
import { paragraph, pageCopy } from "../copy";
import { toDocument } from "../document";
import { ctaSection, full, inset, lead, px, title } from "./treatment-parts";

type Questions = { categories: { id: string; label: string; items: { question: string; answer: string }[] }[] };

/** A group of questions stands on a line that curls up at both ends: no block has a line on one side only. The questions are in the title font, which an accordion has no field for. */
const groupsCss = `
.qb-stack:has(> .qb-accordion) { padding: 16px; border-bottom: 2px solid rgb(250 241 226 / 0.5); border-radius: 0 0 24px 24px; }
@media (min-width: 768px) { .qb-stack:has(> .qb-accordion) { padding: 24px; } }
.qb-accordion-item { border-color: rgb(92 74 61 / 0.2); }
.qb-accordion-item:last-child { border: 0; }
summary { gap: 16px; font: 500 18px/28px var(--qb-font-heading); }
.qb-accordion-marker { width: 12px; height: 12px; opacity: 0.7; }
.qb-accordion .qb-prose { color: rgb(250 241 226 / 0.8); }
`;

export async function faq(): Promise<DocumentData> {
  const page = await pageCopy("faq");
  const [intro, cta] = [page("questions"), page("cta")];
  const { categories } = await readJson<Questions>("faq.json");

  return toDocument("lume-faq", [
    section("Section", { align: "top-left", gap: "none", section: { scheme: "canvas", shape: "bare", width: "full", spacingTop: { base: "3xl", md: "4xl" }, spacingBottom: { base: "2xl", md: "4xl" }, entrance: "none", anchorId: "questions", background: { surface: "waves-subtle-top-light" } }, css: groupsCss }, [
      block("Stack", { gap: "xl", tune: { ...inset(24, 936), base: { ml: 24, mr: 24, mt: 48, mb: 48 }, md: { ml: 32, mr: 32, mt: 32 } } }, [
        block("Stack", { gap: "md", tune: { base: { width: full } } }, [
          title(intro.text("h1"), { level: "h1", size: { base: 4, md: 6 }, mb: 0, tune: { base: { width: full } } }),
          lead(intro.text("p"), { size: "1", align: "start", tone: "80", tune: { base: { maxWidth: px(672) } } }),
        ]),
        ...categories.map(({ label, items }) =>
          block("Stack", { gap: "md", tune: { base: { width: full } } }, [
            title(label, { size: { base: 3, md: 4 }, weight: "400", mb: 0 }),
            block("Accordion", { items: items.map((q) => ({ title: q.question, content: paragraph(q.answer) })), allowMultiple: true, marker: "chevron" }),
          ]),
        ),
      ]),
    ]),
    ctaSection({
      title: cta.text("h2"),
      titleFields: { size: { base: 3, md: 4 } },
      titleGap: 16,
      text: cta.text("p"),
      textFields: { leading: "normal", tune: { base: { maxWidth: px(512) } } },
      buttons: [cta.text("button"), cta.text("button", 1)],
      links: [{ label: cta.text("a"), slug: "contact" }, { label: cta.text("a", 1), slug: "blog" }],
      section: { join: "none", entrance: "none", corners: { top: true, bottom: true }, radius: { base: { px: 24 } }, spacingTop: { base: "xl", md: "2xl-3xl" }, spacingBottom: { base: "xl", md: "2xl-3xl" }, background: { surface: "waves-subtle-bottom" } },
      tune: { base: { mt: 40, ml: 24, mr: 24 }, sm: { ml: 48, mr: 48 }, md: { ml: 80, mr: 80 } },
    }),
  ]);
}
