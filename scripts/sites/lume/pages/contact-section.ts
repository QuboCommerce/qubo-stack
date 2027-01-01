import { block, section, type Block } from "../../lib/build";
import { readShell } from "../content";
import { escapeHtml, paragraph, pageCopy } from "../copy";
import { px } from "./treatment-parts";

/** Where the clinic is on the map, as the live site embeds it. */
export const MAP_URL =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d87.20364755461924!2d4.395823689122034!3d51.2170581386434!2m3!1f296.2458100558658!2f15.119390644696688!3f0!3m2!1i1024!2i768!4f35!3m3!1m2!1s0x47c3f7addd3b22af%3A0x338007c394e80303!2sLum%C3%A9%20Laser%20Clinic!5e1!3m2!1sen!2sbe!4v1769598032541!5m2!1sen!2sbe";

const LINKS = ["laser-removal", "booking", "pricing", "over-lume"];

/**
 * Links in a text have no look of their own in the fields: these are plain until the pointer is on them.
 * The phone and e-mail rows are near black, the WhatsApp mark is green and the phone is filled, which no tone of a text or an icon gives.
 * The map has no shadow field.
 */
const css = `
a { color: inherit; text-decoration: none; }
a:hover { color: #a27960; }
.qb-stack:has(> .qb-button) > .qb-prose { color: #0a0a0a; }
.qb-icon:first-child { color: #00a63e; }
.qb-icon + .qb-icon { color: #4d0218; svg { fill: rgb(214 190 170 / 0.6); } }
.qb-consent-gate { box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); }
`;

type Corners = { top: number; bottom: number; bottomLg: number };

/**
 * Address, page links, phone and e-mail, and the map: the same card at the end of several pages.
 * `slug` is the page it stands on; that link is drawn bold. Corner sizes are in px.
 */
export async function contactSection(slug: string, corners: Partial<Corners> = {}) {
  const at = { top: 24, bottom: 24, bottomLg: corners.bottom ?? 24, ...corners };
  const { business: b } = await readShell();
  const copy = (await pageCopy(slug))("contact");
  const title = (i: number, fields: Record<string, unknown> = {}) => block("Heading", { text: copy.text("h3", i), level: "h3", size: "3", font: "body", weight: "600", ...fields });
  const text = (body: string, fields: Record<string, unknown> = {}) => block("Text", { body, measure: "full", wrap: "wrap", ...fields });
  const [name = ""] = copy.text("p").split("\n");
  const address = copy.link("https://www.google.com/maps");
  const links = LINKS.map((page) => text(`<p><a href="/${page}">${escapeHtml(copy.link(`/${page}`).label)}</a></p>`, { tune: { base: { ml: 1 } }, ...(page === slug ? { weight: "600" } : {}) }));
  const copyButton = (i: number, value: string) =>
    block("Button", { label: copy.button(i), link: { kind: "action", value: "copy", arg: value }, icon: "copy", iconOnly: true, emphasis: "outline", buttonStyle: "quiet-small", size: "sm", tune: { base: { width: px(40), minHeight: px(40) } } });
  const row = (items: Block[], tune?: Record<string, unknown>) => block("Stack", { direction: "row", gap: "2xs", align: "left", ...(tune ? { tune } : {}) }, items);
  const value = (href: string, label: string) => text(`<p><a href="${href}">${escapeHtml(label)}</a></p>`, { size: { base: "-1", sm: "0" } });
  const mail = copy.link("mailto:");
  const phone = copy.link("tel:");
  const column = (tune: Record<string, unknown>, items: Block[], steps: Record<string, unknown> = {}) => block("Stack", { gap: "3xs", tune: { base: { minWidth: px(170), width: px(170), ...tune }, ...steps } }, items);

  return section(
    "Section",
    {
      align: "top-left",
      section: {
        scheme: "cream",
        shape: "card",
        width: "full",
        gutter: "none",
        ...(at.top ? {} : { join: "previous" }),
        corners: { top: at.top > 0, bottom: true },
        radius: { base: { px: at.bottom }, lg: { px: at.bottomLg } },
        spacingTop: { base: "xl", md: "2xl-3xl" },
        spacingBottom: { base: "xl", md: "2xl-3xl" },
        anchorId: "contact",
        entrance: "none",
        background: { surface: "card-grain" },
      },
      ...(at.top ? { tune: { base: { mt: 0 } } } : {}),
      css,
    },
    [
      block("Columns", { alignItems: "stretch", gap: "xl", tune: { base: { ml: 20, mr: 15 }, sm: { ml: 20, mr: 20 }, md: { ml: 40, mr: 40 }, lg: { ml: 96, mr: 96 }, xl: { width: { v: 75, u: "vw" }, maxWidth: px(1000), ml: "auto", mr: "auto" } } }, {
        left: [
          // Side by side on large phones, where the page links make room.
          block("Stack", { gap: "md", direction: { base: "column", sm: "row", md: "column" } }, [
            block("Stack", { direction: "row", gap: "none" }, [
              column({}, [
                title(0),
                text(`<p>${escapeHtml(name)}<br><a href="${escapeHtml(address.href!)}">${escapeHtml(b.line1)},<br>${escapeHtml(`${b.postalCode} ${b.city}`)}</a></p>`, { leading: "relaxed" }),
                text(paragraph(b.vatNumber)),
              ]),
              column({ ml: 9, width: px(161), minWidth: px(161) }, [title(1), ...links], { sm: { hide: true }, md: { hide: false } }),
            ]),
            block("Stack", { gap: "3xs", tune: { base: {}, md: { mt: 5 }, lg: { mt: 13 } } }, [
              title(2, { leading: "relaxed" }),
              row([text(paragraph(copy.text("span")), { tracking: "wider", tune: { base: { minWidth: px(50) } } }), copyButton(0, mail.label), value(mail.href!, mail.label)], { base: { mt: 8 } }),
              row([
                block("Icon", { icon: "whatsapp", size: "md", tone: "text", framed: false, tune: { base: { ml: 2, scale: 1.2 } } }),
                block("Icon", { icon: "phone", size: "md", tone: "text", framed: false, tune: { base: { ml: 4, mr: 3 } } }),
                copyButton(1, phone.label),
                value(phone.href!, phone.label),
              ]),
            ]),
          ]),
        ],
        right: [block("Embed", { url: MAP_URL, title: `${b.line1}, ${b.postalCode} ${b.city}`, height: { base: px(320), sm: px(540), md: px(320) }, radius: { step: "xl" }, tune: { base: { mt: -4 }, md: { mt: 0 } } })],
      }),
    ],
  );
}
