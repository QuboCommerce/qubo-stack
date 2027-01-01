import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { pageCopy } from "../copy";
import { toDocument } from "../document";
import { contactSection } from "./contact-section";
import { actionsCss, arrowLinks, bigButtons } from "./parts";

/**
 * One cream background with its waves behind three sections: the title, the price list and the buttons.
 * A surface ends with its own section, so the title's is stretched. The price list has a fixed height, so the total is fixed too.
 */
const titleCss = `
&::before { content: ""; position: absolute; inset: 0 0 auto; height: 1368px; border-radius: 32px 32px 0 0; background: #faf1e2; }
.qb-surface-layer { bottom: auto; height: 1368px; border-radius: 32px 32px 0 0; }
h3 { line-height: 40px; }
h2 { line-height: 32px; }
@media (min-width: 640px) { &::before, .qb-surface-layer { border-radius: 0; } }
@media (min-width: 768px) { &::before, .qb-surface-layer { height: 1424px; } h3 { line-height: 48px; } h2 { line-height: 40px; } }
`;
const listCss = `
> .qb-container { padding-inline: 8px; }
.qb-booking-frame { max-width: 1000px; margin-inline: auto; border-color: #66574f; border-radius: 24px !important; filter: drop-shadow(0 25px 25px rgb(0 0 0 / 0.15)); }
@media (min-width: 768px) { > .qb-container { padding-inline: 48px; } }
`;

export async function pricing(): Promise<DocumentData> {
  const copy = (await pageCopy("pricing"))("prices");
  const bare = { scheme: "cream", shape: "bare", width: "full", entrance: "none" };
  return toDocument(
    "lume-pricing",
    [
      section("Section", { align: "top", gap: "none", section: { ...bare, spacingTop: "xl", spacingBottom: "2xl", anchorId: "prices", background: { surface: "waves-medium-top" } }, css: titleCss }, [
        block("Heading", { text: copy.text("h3"), level: "h3", size: { base: "5", md: "6" }, font: "body", weight: "200", tracking: "wide", align: "center", tune: { base: { mt: 96 } } }),
        block("Heading", { text: copy.text("h2"), level: "h2", size: { base: "3", md: "5" }, italic: "on", shadow: "soft", align: "center" }),
      ]),
      section("Booking", {
        header: { title: "", intro: "", eyebrow: "" },
        provider: "salonized",
        mode: "services",
        fallbackLabel: copy.text("a"),
        height: { v: 800, u: "px" },
        section: { ...bare, spacingTop: "none", spacingBottom: "none", anchorId: "price-list" },
        css: listCss,
      }),
      section("Section", { align: "top", gap: "md", section: { ...bare, spacingTop: "3xl", spacingBottom: { base: "xl", md: "4xl" }, anchorId: "prices-cta" }, css: actionsCss }, [
        bigButtons([{ label: copy.text("button", 1), page: "booking" }]),
        arrowLinks([
          { label: copy.text("a", 1), page: "behandeling-gentlemax" },
          { label: copy.text("a", 2), page: "blog" },
        ]),
      ]),
      await contactSection("pricing", { top: 0, bottom: 24, bottomLg: 32 }),
    ],
    { headerTone: "dark" },
  );
}
