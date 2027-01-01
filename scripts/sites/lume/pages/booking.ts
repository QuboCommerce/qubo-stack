import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { escapeHtml, pageCopy } from "../copy";
import { toDocument } from "../document";
import { contactSection } from "./contact-section";
import { full, px } from "./treatment-parts";

/** The clinic's id in the Salonized widget code. */
const COMPANY_ID = "AJt97kNwtmNwoKtaGUE7vnoT";

/** What the live page stresses, as [tag, first word, last word]; the captured copy is plain text. */
const STRESSED: [string, number, number][] = [["strong", 9, 10], ["em", 38, 44], ["strong", 55, 59]];

const stressed = (text: string) => {
  const words = text.split(/\s+/).map(escapeHtml);
  for (const [tag, from, to] of STRESSED) {
    const [, word, mark] = /^(.*?)([.,]?)$/.exec(words[to]!)!;
    words[from] = `<${tag}>${words[from]}`;
    words[to] = `${to === from ? words[from] : word}</${tag}>${mark}`;
  }
  return `<p>${words.join(" ")}</p>`;
};

/**
 * One full-height light behind two sections, and the two together in the middle of the screen: a surface and
 * an alignment end with their own section. While the widget waits for consent its content is shorter than the
 * screen (`--content`); with the calendar loaded it starts at the top. The text is 15px, between two type steps,
 * and its first stressed words are lighter than the second.
 */
const panelCss = `
--content: 772.6px;
--spare: 0px;
--panel: calc(var(--content) + 800px);
padding-top: calc(104px + var(--spare));
&::before { content: ""; position: absolute; z-index: -1; inset: 0 0 auto; height: var(--panel); background: radial-gradient(circle at center, rgb(162 121 96 / 0.3), transparent 70%); }
.qb-prose { font-size: 15px !important; }
.qb-prose strong:first-of-type { font-weight: 600; }
&:has(+ .qb-section .qb-consent-gate[data-state="waiting"]) { --spare: max(0px, (100vh - var(--content)) / 2); --panel: max(100vh, var(--content)); }
&:has(+ .qb-section .qb-consent-gate[data-state="waiting"]) + .qb-section { margin-bottom: calc(80px + max(0px, (100vh - 772.6px) / 2)) !important; }
@media (min-width: 400px) { --content: 723.9px; &:has(+ .qb-section .qb-consent-gate[data-state="waiting"]) + .qb-section { margin-bottom: calc(80px + max(0px, (100vh - 723.9px) / 2)) !important; } }
@media (min-width: 768px) { --content: 686.6px; padding-top: calc(128px + var(--spare)); &:has(+ .qb-section .qb-consent-gate[data-state="waiting"]) + .qb-section { margin-bottom: calc(80px + max(0px, (100vh - 686.6px) / 2)) !important; } }
@media (min-width: 1024px) { --content: 662.3px; &:has(+ .qb-section .qb-consent-gate[data-state="waiting"]) + .qb-section { margin-bottom: calc(80px + max(0px, (100vh - 662.3px) / 2)) !important; } }
`;

export async function booking(): Promise<DocumentData> {
  const copy = (await pageCopy("booking"))("booking");
  const bare = { shape: "bare", width: "full", entrance: "none" };
  return toDocument("lume-booking", [
    section("Section", { align: "top", gap: "md", section: { ...bare, spacingTop: "3xl", spacingBottom: "lg", anchorId: "booking" }, css: panelCss }, [
      block("Heading", { text: copy.text("h2"), level: "h2", size: { base: "3", md: "5" }, shadow: "soft", leading: "relaxed", align: "center" }),
      block("Stack", { gap: "none", align: "top", tune: { base: { width: full, maxWidth: px(896) } } }, [
        block("Text", { body: stressed(copy.text("p")), leading: "relaxed", align: "center", measure: "full", tune: { base: { ml: 16, mr: 16 }, md: { ml: 112, mr: 112 } } }),
      ]),
    ]),
    section("Booking", {
      header: { title: "", intro: "", eyebrow: "" },
      provider: "salonized",
      account: COMPANY_ID,
      mode: "widget",
      fallbackLabel: copy.text("a"),
      fallbackLink: { kind: "url", value: copy.link("https://lume-2.salonized.com").href },
      height: { base: px(281.5), md: px(249.5) },
      border: false,
      section: { ...bare, spacingTop: "none", spacingBottom: "md", anchorId: "widget" },
      tune: { base: { ml: 16, mr: 16, mb: 80 }, md: { ml: 0, mr: 0 }, lg: { width: px(896), ml: "auto", mr: "auto" } },
    }),
    await contactSection("booking"),
  ]);
}
