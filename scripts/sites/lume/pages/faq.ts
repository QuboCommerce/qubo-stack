import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { readJson } from "../content";
import { paragraph, pageCopy } from "../copy";
import { toDocument } from "../document";
import { actionsCss, arrowLinks, bigButtons } from "./parts";

type Questions = { categories: { id: string; label: string; items: { question: string; answer: string }[] }[] };

/**
 * Also styles the question groups that follow, so they share one box instead of seven. Their
 * waves and glow belong to this section as well, stretched to the height of all groups closed.
 */
const introCss = `
padding: 144px 24px 48px;
> .qb-container { max-width: 936px; }
h1 { width: 100%; line-height: 36px; }
.qb-prose { max-width: 672px; color: rgb(250 241 226 / 0.8); line-height: 28px; }
&::before { content: ""; position: absolute; z-index: -1; inset: 0 0 auto; height: 2582px; background: radial-gradient(circle at center, rgb(162 121 96 / 0.1), transparent 70%); }
.qb-surface-layer { bottom: auto; height: 2582px; }
~ [data-block="Faq"] {
  padding: 0 24px 48px;
  > .qb-container { max-width: 936px; }
  .qb-faq { gap: 24px; padding: 16px; border-bottom: 2px solid rgb(250 241 226 / 0.5); border-radius: 0 0 24px 24px; }
  .qb-section-header { margin: 0; max-width: none; }
  h2 { font-size: 24px !important; line-height: 32px; font-weight: 400; }
  .qb-faq-items { max-width: none; }
  .qb-faq-item { border-color: rgb(92 74 61 / 0.2); }
  .qb-faq-item:last-child { border: 0; }
  summary { gap: 16px; padding-block: 16px; font: 500 18px/28px var(--qb-font-heading); }
  summary::after { content: "↓"; flex: none; font: 400 16px/24px var(--qb-font-body); color: rgb(250 241 226 / 0.7); transition: rotate 0.3s ease-in-out; }
  details[open] summary::after { rotate: 180deg; }
  .qb-faq-icon { display: none; }
  .qb-faq-item > p { margin: 0; padding-bottom: 16px; line-height: 24px; color: rgb(250 241 226 / 0.8); }
}
~ [data-block="Faq"]:has(+ [data-block="Section"]) { padding-bottom: 112px; }
@media (min-width: 400px) { &::before, .qb-surface-layer { height: 2414px; } }
@media (min-width: 768px) {
  padding: 160px 32px 48px;
  h1 { line-height: 48px; }
  &::before, .qb-surface-layer { height: 2506px; }
  ~ [data-block="Faq"] { padding-inline: 32px; .qb-faq { padding: 24px; } h2 { font-size: 30px !important; line-height: 36px; } }
  ~ [data-block="Faq"]:has(+ [data-block="Section"]) { padding-bottom: 176px; }
}
`;

const ctaCss = `
width: auto;
margin: 40px 24px 0;
padding: 48px 24px;
border-radius: 24px;
h2 { line-height: 32px; }
.qb-prose { max-width: 512px; color: rgb(92 74 61 / 0.8); margin-bottom: 16px; }
.rich-text > * { text-wrap: wrap; }
.qb-surface-layer { rotate: 180deg; }
.qb-button-group + .qb-button-group { margin-top: 8px; }
@media (min-width: 640px) { margin-inline: 48px; }
@media (min-width: 768px) { margin-inline: 80px; padding-block: 80px; h2 { line-height: 36px; } }
${actionsCss}`;

export async function faq(): Promise<DocumentData> {
  const page = await pageCopy("faq");
  const [intro, cta] = [page("questions"), page("cta")];
  const { categories } = await readJson<Questions>("faq.json");
  const flat = { shape: "bare", width: "full", spacingTop: "none", spacingBottom: "none", entrance: "none" };

  return toDocument("lume-faq", [
    section("Section", { align: "top-left", gap: "md", section: { ...flat, anchorId: "questions", background: { surface: "waves-subtle-top" } }, css: introCss }, [
      block("Heading", { text: intro.text("h1"), level: "h1", size: { base: "4", md: "6" } }),
      block("Text", { body: paragraph(intro.text("p")), size: "1" }),
    ]),
    ...categories.map(({ id, label, items }) =>
      section("Faq", {
        header: { title: label, intro: "", eyebrow: "", align: "start" },
        items,
        // One FAQ result is allowed per page, and these are seven blocks.
        structuredData: false,
        section: { ...flat, anchorId: id },
      }),
    ),
    section("Section", { align: "top", gap: "sm", section: { ...flat, scheme: "cream", shape: "band", anchorId: "cta", background: { surface: "waves-subtle-bottom" } }, css: ctaCss }, [
      block("Heading", { text: cta.text("h2"), level: "h2", size: { base: "3", md: "4" }, align: "center" }),
      block("Text", { body: paragraph(cta.text("p")), align: "center" }),
      bigButtons([{ label: cta.text("button"), page: "booking" }, { label: cta.text("button", 1), page: "pricing" }]),
      arrowLinks([{ label: cta.text("a"), page: "contact" }, { label: cta.text("a", 1), page: "blog" }]),
    ]),
  ]);
}
