import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { escapeHtml, pageCopy } from "../copy";
import { toDocument } from "../document";
import { contactSection } from "./contact-section";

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
 * One full-height panel with a glow, over two sections. While the widget waits for consent its content is
 * shorter than the screen (`--content`) and stands in the middle; with the calendar loaded it starts at the top.
 */
const panelCss = `
--content: 772.6px;
--spare: 0px;
@media (min-width: 400px) { --content: 723.9px; }
@media (min-width: 768px) { --content: 686.6px; }
@media (min-width: 1024px) { --content: 662.3px; }
`;
const centred = "--spare: max(0px, (100vh - var(--content)) / 2);";
const titleCss = `${panelCss}
--panel: calc(var(--content) + 800px);
padding-top: calc(104px + var(--spare));
&:has(+ .qb-section .qb-consent-gate[data-state="waiting"]) { ${centred} --panel: max(100vh, var(--content)); }
&::before { content: ""; position: absolute; z-index: -1; inset: 0 0 auto; height: var(--panel); background: radial-gradient(circle at center, rgb(162 121 96 / 0.3), transparent 70%); }
.qb-prose { max-width: 896px; padding-inline: 16px; font-size: 15px !important; }
.qb-prose strong { font-weight: 600; }
.qb-prose strong ~ em ~ strong { font-weight: 700; }
@media (min-width: 768px) { padding-top: calc(128px + var(--spare)); .qb-prose { padding-inline: 112px; } }
`;
const widgetCss = `${panelCss}
margin-bottom: calc(80px + var(--spare));
&:has(.qb-consent-gate[data-state="waiting"]) { ${centred} }
> .qb-container { max-width: 896px; padding: 0 16px 22.5px !important; }
.qb-booking-frame { border-radius: 16px !important; }
.qb-consent-gate { min-height: 249px; }
@media (min-width: 768px) { > .qb-container { padding: 0 !important; } }
`;

export async function booking(): Promise<DocumentData> {
  const copy = (await pageCopy("booking"))("booking");
  const bare = { shape: "bare", width: "full", entrance: "none" };
  return toDocument("lume-booking", [
    section("Section", { align: "top", gap: "md", section: { ...bare, spacingTop: "3xl", spacingBottom: "lg", anchorId: "booking" }, css: titleCss }, [
      block("Heading", { text: copy.text("h2"), level: "h2", size: { base: "3", md: "5" }, shadow: "soft", leading: "relaxed", align: "center" }),
      block("Text", { body: stressed(copy.text("p")), leading: "relaxed", align: "center" }),
    ]),
    section("Booking", {
      header: { title: "", intro: "", eyebrow: "" },
      provider: "salonized",
      account: COMPANY_ID,
      mode: "widget",
      fallbackLabel: copy.text("a"),
      fallbackLink: { kind: "url", value: copy.link("https://lume-2.salonized.com").href },
      height: { base: { v: 249, u: "px" } },
      border: false,
      section: { ...bare, spacingTop: "none", spacingBottom: "md", anchorId: "widget" },
      css: widgetCss,
    }),
    await contactSection("booking"),
  ]);
}
