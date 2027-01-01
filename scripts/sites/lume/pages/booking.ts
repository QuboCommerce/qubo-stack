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
const panel = (content: number, top: number) => `--content: ${content}px; --top: ${top}px;`;
const titleCss = `
${panel(773, 104)}
--spare: 0px;
--panel: calc(var(--content) + 800px);
padding-top: calc(var(--top) + var(--spare));
&:has(+ .qb-section .qb-consent-gate[data-state="waiting"]) { --spare: max(0px, (100vh - var(--content)) / 2); --panel: max(100vh, var(--content)); }
&::before { content: ""; position: absolute; z-index: -1; inset: 0 0 auto; height: var(--panel); background: radial-gradient(circle at center, rgb(162 121 96 / 0.3), transparent 70%); }
.qb-prose { max-width: 896px; padding-inline: 16px; font-size: 15px !important; }
.qb-prose strong { font-weight: 600; }
.qb-prose strong ~ em ~ strong { font-weight: 700; }
@media (min-width: 768px) { ${panel(687, 128)} .qb-prose { padding-inline: 112px; } }
@media (min-width: 1024px) { ${panel(662, 128)} }
`;
const widgetCss = `
margin-bottom: 80px;
padding-inline: 16px;
> .qb-container { max-width: 896px; }
.qb-booking-frame { border-radius: 16px !important; }
.qb-consent-gate { min-height: 249px; }
&:has(.qb-consent-gate[data-state="waiting"]) { margin-bottom: calc(80px + max(0px, (100vh - 773px) / 2)); }
@media (min-width: 768px) { &:has(.qb-consent-gate[data-state="waiting"]) { margin-bottom: calc(80px + max(0px, (100vh - 687px) / 2)); } }
@media (min-width: 1024px) { &:has(.qb-consent-gate[data-state="waiting"]) { margin-bottom: calc(80px + max(0px, (100vh - 662px) / 2)); } }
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
