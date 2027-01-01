import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { escapeHtml, paragraph, pageCopy } from "../copy";
import { readShell } from "../content";
import { toDocument } from "../document";
import { MAP_URL } from "./contact-section";
import { actionsCss, arrowLinks, bigButtons } from "./parts";

const inner = "padding-inline: 24px; > .qb-container { max-width: 952px; }";

const heroCss = `
background-image: radial-gradient(circle at center, rgb(162 121 96 / 0.5), transparent 100%);
${inner}
h1 { line-height: 36px; }
.qb-prose { max-width: 672px; color: rgb(250 241 226 / 0.9); }
@media (min-width: 768px) { h1 { line-height: 48px; } }
`;

/** Measured column gaps, icon and network tiles, square copy buttons, and a map as tall as the list beside it. */
const detailsCss = `
border-radius: 24px 24px 0 0;
${inner}
h2 { line-height: 32px; }
.qb-columns { width: 100%; gap: 48px !important; }
.qb-prose { color: rgb(92 74 61 / 0.8); }
.rich-text > * { text-wrap: wrap; }
.qb-prose a { color: inherit; text-decoration: none; }
.qb-prose a[href^="mailto:"] { word-break: break-all; }
.qb-prose a:hover { color: #a27960; }
.qb-prose p + p { margin-top: 4px; }
.qb-prose p:has(br) + p { margin-top: 0; }
.qb-prose strong { font-weight: 500; }
h3 { font-size: 16px !important; line-height: 24px; }
.qb-icon { width: 48px; height: 48px; font-size: 24px; border-radius: 12px; background: rgb(162 121 96 / 0.2); }
.qb-icon + .qb-stack { flex: 1; min-width: 0; }
.qb-button[data-qb-action] { width: 50px; height: 32px; min-height: 0; padding: 0; gap: 0; flex: none; border: 1px solid lab(48 10.9 14.5 / 0.6); border-radius: 12px; background: transparent; box-shadow: none; }
.qb-button[data-qb-action]:hover { background: rgb(162 121 96 / 0.2); }
.qb-button[data-qb-action] > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.qb-button[data-qb-action] svg { width: 16px; height: 16px; }
.qb-social { margin: 0; }
.qb-social a { width: 48px; height: 48px; border-radius: 12px; color: #fff; background: #25d366; }
.qb-social li:first-child a { background: linear-gradient(to bottom right, #833ab4, #e1306c, #f77737); }
.qb-consent-gate, .qb-embed { aspect-ratio: auto !important; width: 100%; height: 100%; min-height: 400px; border-radius: 24px !important; }
.qb-consent-gate { box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); }
@media (min-width: 768px) { h2 { line-height: 36px; } }
@media (min-width: 1024px) { .qb-columns { gap: 64px !important; } }
`;

const ctaCss = `
border-radius: 0 0 24px 24px;
border-top: 1px solid rgb(162 121 96 / 0.1);
${inner}
h2 { line-height: 32px; }
.qb-prose { max-width: 512px; color: rgb(92 74 61 / 0.8); margin-bottom: 16px; }
.rich-text > * { text-wrap: wrap; }
.qb-surface-layer { rotate: 180deg; }
.qb-button-group + .qb-button-group { margin-top: 8px; }
@media (min-width: 768px) { padding-block: 80px; h2 { line-height: 36px; } }
${actionsCss}`;

/** Opening hours: the times are set a little heavier than the days. */
const hours = (line: string) => paragraph(line).replace(/\d+:\d+u.*(?=<\/p>)/, "<strong>$&</strong>");

export async function contact(): Promise<DocumentData> {
  const page = await pageCopy("contact");
  const [hero, details, cta] = [page("hero"), page("details"), page("cta")];
  const card = (await pageCopy("booking"))("contact");
  const { business: b } = await readShell();
  const phone = details.link("tel:");
  const mail = details.link("mailto:");
  const [name, street, city, vat] = details.all("span") as [string, string, string, string];

  const copyButton = (label: string, value: string) => block("Button", { label, link: { kind: "action", value: "copy", arg: value }, icon: "copy", emphasis: "ghost", buttonStyle: "plain", size: "sm" });
  const withCopy = (link: { label: string; href?: string }, label: string) =>
    block("Stack", { direction: "row", gap: "xs", align: "left" }, [block("Text", { body: `<p><a href="${link.href}">${escapeHtml(link.label)}</a></p>` }), copyButton(label, link.label)]);
  const item = (icon: string, i: number, content: ReturnType<typeof block>) =>
    block("Stack", { direction: "row", gap: "sm", align: "top-left" }, [
      block("Icon", { icon, framed: true, tone: "text" }),
      block("Stack", { gap: "3xs" }, [block("Heading", { text: details.text("h3", i), level: "h3", size: "1", font: "body", weight: "600" }), content]),
    ]);
  const band = { scheme: "cream", shape: "band", width: "full", entrance: "none" };

  return toDocument("lume-contact", [
    section("Section", { align: "top", gap: "md", section: { shape: "bare", width: "full", spacingTop: { base: "3xl", md: "4xl" }, spacingBottom: { base: "3xl", md: "4xl" }, anchorId: "hero", entrance: "none" }, css: heroCss }, [
      block("Heading", { text: hero.text("h1"), level: "h1", size: { base: "4", md: "6" }, shadow: "soft", align: "center" }),
      block("Text", { body: paragraph(hero.text("p")), size: { base: "1", md: "2" }, leading: "relaxed", align: "center" }),
    ]),
    section("Section", { align: "top-left", section: { ...band, spacingTop: { base: "lg", md: "3xl" }, spacingBottom: { base: "lg", md: "3xl" }, anchorId: "details", background: { surface: "waves-medium-top" } }, css: detailsCss }, [
      block("Columns", { alignItems: "stretch" }, {
        left: [
          block("Stack", { gap: "lg" }, [
            block("Heading", { text: details.text("h2"), level: "h2", size: { base: "3", md: "4" }, weight: "600" }),
            item("map-pin", 0, block("Text", { body: `<p><a href="${escapeHtml(card.link("https://www.google.com/maps").href!)}">${escapeHtml(name)}<br>${escapeHtml(street)}<br>${escapeHtml(city)}</a></p>${paragraph(vat)}` })),
            item("phone", 1, withCopy(phone, card.button(1))),
            item("mail", 2, withCopy(mail, card.button(0))),
            item("clock", 3, block("Text", { body: details.all("p").slice(0, 2).map(hours).join("") })),
            block("Stack", { gap: "sm", tune: { base: { mt: 8 } } }, [
              block("Heading", { text: details.text("h3", 4), level: "h3", size: "1", font: "body", weight: "600" }),
              block("SocialLinks", { gap: "sm", items: [{ platform: "instagram", url: details.link("https://instagram.com").href, label: "" }, { platform: "whatsapp", url: details.link("https://wa.me").href, label: "" }] }),
            ]),
          ]),
        ],
        right: [block("Embed", { url: MAP_URL, title: `${b.line1}, ${b.postalCode} ${b.city}`, radius: "lg" })],
      }),
    ]),
    section("Section", { align: "top", gap: "sm", section: { ...band, spacingTop: { base: "xl", md: "3xl" }, spacingBottom: { base: "xl", md: "3xl" }, anchorId: "cta", background: { surface: "waves-subtle-bottom" } }, css: ctaCss }, [
      block("Heading", { text: cta.text("h2"), level: "h2", size: { base: "3", md: "4" }, align: "center" }),
      block("Text", { body: paragraph(cta.text("p")), align: "center" }),
      bigButtons([{ label: cta.text("button", 0), page: "booking" }, { label: cta.text("button", 1), page: "pricing" }]),
      arrowLinks([{ label: cta.text("div"), page: "blog" }]),
    ]),
  ]);
}
