import type { DocumentData } from "@qubo/blocks";
import { block, section, type Block } from "../../lib/build";
import { escapeHtml, paragraph, pageCopy } from "../copy";
import { readShell } from "../content";
import { toDocument } from "../document";
import { MAP_URL } from "./contact-section";
import { copyText, ctaSection, firstCard, inset, onLight, px, title } from "./treatment-parts";

/** No fields for links in a text that are plain until the pointer is on them, a long address that may break anywhere, wide copy buttons, network tiles without names, or a shadow on the map. */
const detailsCss = `
.qb-prose a { color: inherit; text-decoration: none; }
.qb-prose a:hover { color: #a27960; }
.qb-prose { min-width: 0; overflow-wrap: anywhere; }
.qb-prose strong { font-weight: 500; }
.qb-button[data-icon-only] { aspect-ratio: auto; }
.qb-social a { min-width: 0; font-size: 0; }
.qb-consent-gate { box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); }
`;

const column = inset(24, 952);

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

  const copyButton = (label: string, value: string) =>
    block("Button", { label, link: { kind: "action", value: "copy", arg: value }, icon: "copy", iconOnly: true, emphasis: "outline", buttonStyle: "quiet-small", size: "sm", tune: { base: { width: px(50), minWidth: px(50), minHeight: px(32) } } });
  const text = (body: string, fields: Record<string, unknown> = {}) => copyText(body, { leading: "inherit", tone: "80", ...fields });
  const withCopy = (link: { label: string; href?: string }, label: string) =>
    block("Stack", { direction: "row", gap: "xs", align: "left" }, [text(`<p><a href="${link.href}">${escapeHtml(link.label)}</a></p>`), copyButton(label, link.label)]);
  const item = (icon: string, i: number, content: Block[]) =>
    block("Stack", { direction: "row", gap: "sm", align: "top-left", tune: { base: { mt: 16 } } }, [
      block("Container", { surface: "tile-accent", padding: "xs", radius: { step: "md" }, gap: "none", tune: { base: { width: px(48), minWidth: px(48), minHeight: px(48) } } }, [
        block("Icon", { icon, size: "md", framed: false, tone: "text", tune: { base: { ml: 2, mt: 2, scale: 1.2 } } }),
      ]),
      block("Stack", { gap: "3xs" }, [block("Heading", { text: details.text("h3", i), level: "h3", size: "0", font: "body", weight: "600" }), ...content]),
    ]);

  return toDocument("lume-contact", [
    section("Section", { align: "top", gap: "md", section: { ...onLight("spot-center-wide"), spacingTop: { base: "3xl", md: "4xl" }, spacingBottom: { base: "3xl", md: "4xl" }, anchorId: "hero", entrance: "none" } }, [
      title(hero.text("h1"), { level: "h1", size: { base: 4, md: 6 }, shadow: "soft", align: "center", mb: 0 }),
      copyText(hero.text("p"), { size: { base: "1", md: "2" }, tone: "90", align: "center", tune: { base: { ml: 24, mr: 24, maxWidth: px(672) } } }),
    ]),
    section(
      "Section",
      {
        align: "top-left",
        ...firstCard,
        section: { ...firstCard.section, entrance: "none", corners: { top: true, bottom: false }, radius: { base: { px: 24 } }, spacingTop: { base: "lg", md: "3xl" }, spacingBottom: { base: "lg", md: "3xl" }, anchorId: "details", background: { surface: "waves-medium-top" } },
        css: detailsCss,
      },
      [
        block("Columns", { alignItems: "stretch", gap: { base: "xl", lg: "2xl" }, tune: column }, {
          left: [
            title(details.text("h2"), { size: { base: 3, md: 4 }, weight: "600", mb: 0 }),
            item("map-pin", 0, [
              text(`<p><a href="${escapeHtml(card.link("https://www.google.com/maps").href!)}">${escapeHtml(name)}<br>${escapeHtml(street)}<br>${escapeHtml(city)}</a></p>`),
              text(vat, { tune: { base: { mt: -4 } } }),
            ]),
            item("phone", 1, [withCopy(phone, card.button(1))]),
            item("mail", 2, [withCopy(mail, card.button(0))]),
            item("clock", 3, details.all("p").slice(0, 2).map((line) => text(hours(line)))),
            block("Stack", { gap: "sm", tune: { base: { mt: 24 } } }, [
              block("Heading", { text: details.text("h3", 4), level: "h3", size: "0", font: "body", weight: "600" }),
              block("SocialLinks", { look: "tiles", items: [{ platform: "instagram", url: details.link("https://instagram.com").href, label: "" }, { platform: "whatsapp", url: details.link("https://wa.me").href, label: "" }] }),
            ]),
          ],
          right: [block("Embed", { url: MAP_URL, title: `${b.line1}, ${b.postalCode} ${b.city}`, height: { base: px(400), md: px(656), lg: px(616) }, radius: { step: "xl" } })],
        }),
      ],
    ),
    ctaSection({
      title: cta.text("h2"),
      titleFields: { size: { base: 3, md: 4 }, tune: { base: { mt: 1 } } },
      titleGap: 16,
      text: cta.text("p"),
      textFields: { leading: "normal", tune: { base: { maxWidth: px(512) } } },
      buttons: [cta.text("button", 0), cta.text("button", 1)],
      links: [{ label: cta.text("div"), slug: "blog" }],
      section: { entrance: "none", corners: { top: false, bottom: true }, radius: { base: { px: 24 } }, spacingTop: { base: "xl", md: "2xl-3xl" }, spacingBottom: { base: "xl", md: "2xl-3xl" }, background: { surface: "waves-subtle-bottom" } },
    }),
  ]);
}
