import { block, section } from "../../lib/build";
import { readShell } from "../content";
import { escapeHtml, paragraph, pageCopy } from "../copy";

/** Where the clinic is on the map, as the live site embeds it. */
export const MAP_URL =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d87.20364755461924!2d4.395823689122034!3d51.2170581386434!2m3!1f296.2458100558658!2f15.119390644696688!3f0!3m2!1i1024!2i768!4f35!3m3!1m2!1s0x47c3f7addd3b22af%3A0x338007c394e80303!2sLum%C3%A9%20Laser%20Clinic!5e1!3m2!1sen!2sbe!4v1769598032541!5m2!1sen!2sbe";

const LINKS = ["laser-removal", "booking", "pricing", "over-lume"];

/** The measured gutters, the two fixed 170px columns, square copy buttons and a map with a height: none has a field. */
const css = ({ top, bottom, bottomLg }: Corners) => `
margin-inline: 0;
padding-inline: 20px;
border-radius: ${top}px ${top}px ${bottom}px ${bottom}px;
> .qb-container { max-width: 1000px; padding-inline: 0; }
.qb-columns { width: 100%; gap: 44px !important; }
.qb-column > .qb-stack { height: 100%; }
.qb-stack a { color: inherit; text-decoration: none; }
.qb-stack a:hover { color: #a27960; }
.qb-prose { flex: none; }
.qb-prose strong { font-weight: 600; }
.qb-prose p + p { margin-top: 4px; }
.qb-stack > .qb-stack:first-child:not(:only-child) {
  .qb-stack { width: 170px; flex: none; }
  .qb-heading { line-height: 32px; }
  .qb-prose p:has(> br) { line-height: 26px; }
  .qb-stack:last-child > .qb-heading { padding-inline-start: 9px; }
  .qb-stack:last-child > .qb-prose { padding-inline-start: 10px; }
}
.qb-stack > .qb-stack:last-child:has(.qb-button) {
  .qb-stack { color: #0a0a0a; }
  .qb-stack + .qb-stack { margin-top: -8px; }
  .qb-stack > .qb-prose:first-child { flex: 0 1 auto; min-width: 50px; letter-spacing: 0.05em; }
  .qb-stack > .qb-prose:last-child { font-size: 14.4px !important; }
  .qb-icon { font-size: 20px; }
  .qb-icon:first-child { margin-inline-start: 2px; color: #00a63e; transform: scale(1.2); }
  .qb-icon + .qb-icon { margin-inline: 4px 3px; color: #4d0218; svg { fill: rgb(214 190 170 / 0.6); } }
}
.qb-columns .qb-button[data-qb-action] { width: 40px; height: 40px; min-height: 0; padding: 0; gap: 0; flex: none; border-width: 1px; border-color: lab(48 10.9 14.5 / 0.6); border-radius: 10px; box-shadow: none; color: #5c4a3d; }
.qb-button[data-qb-action] > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.qb-button[data-qb-action] svg { width: 16px; height: 16px; }
.qb-consent-gate, .qb-embed { aspect-ratio: auto !important; width: 100%; height: 320px; border-radius: 24px !important; }
.qb-consent-gate { box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); }
@media (min-width: 540px) and (max-width: 767px) { .qb-column > .qb-stack { flex-direction: row; justify-content: space-between !important; } }
@media (min-width: 540px) and (max-width: 743px) { .qb-stack > .qb-stack:first-child > .qb-stack:last-child:has(.qb-prose):not(:first-child) { display: none; } }
@media (min-width: 640px) { .qb-stack > .qb-stack:last-child:has(.qb-button) .qb-stack > .qb-prose:last-child { font-size: 16px !important; } }
@media (min-width: 640px) and (max-width: 767px) { .qb-consent-gate, .qb-embed { height: 540px; } }
@media (min-width: 768px) { padding: 80px 40px; .qb-columns { gap: 48px !important; } .qb-column > .qb-stack { justify-content: space-between !important; } .qb-column > .qb-stack > .qb-stack:last-child:not(:only-child) { margin-bottom: 4px; } }
@media (min-width: 1024px) { padding-inline: 96px; border-radius: ${top}px ${top}px ${bottomLg}px ${bottomLg}px; }
@media (min-width: 1280px) { padding-inline: 160px; }
@media (min-width: 1536px) { padding-inline: 192px; }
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
  const title = (i: number) => block("Heading", { text: copy.text("h3", i), level: "h3", size: "3", font: "body", weight: "600", ...(i === 2 ? { leading: "relaxed" } : {}) });
  const [name = ""] = copy.text("p").split("\n");
  const address = copy.link("https://www.google.com/maps");
  const links = LINKS.map((page) => {
    const { label } = copy.link(`/${page}`);
    const text = escapeHtml(label);
    return `<p><a href="/${page}">${page === slug ? `<strong>${text}</strong>` : text}</a></p>`;
  });
  const copyButton = (i: number, value: string) => block("Button", { label: copy.button(i), link: { kind: "action", value: "copy", arg: value }, icon: "copy", emphasis: "outline", buttonStyle: "plain", size: "sm" });
  const row = (items: ReturnType<typeof block>[]) => block("Stack", { direction: "row", gap: "2xs", align: "left" }, items);
  const mail = copy.link("mailto:");
  const phone = copy.link("tel:");

  return section("Section", { align: "top-left", section: { scheme: "cream", shape: "band", width: "full", spacingTop: { base: "xl", md: "3xl" }, spacingBottom: { base: "xl", md: "3xl" }, anchorId: "contact", entrance: "none", background: { surface: "card-grain" } }, css: css(at) }, [
    block("Columns", { alignItems: "stretch" }, {
      left: [
        block("Stack", { gap: "md" }, [
          block("Stack", { direction: "row", gap: "none" }, [
            block("Stack", { gap: "3xs" }, [
              title(0),
              block("Text", { body: `<p>${escapeHtml(name)}<br><a href="${escapeHtml(address.href!)}">${escapeHtml(b.line1)},<br>${escapeHtml(`${b.postalCode} ${b.city}`)}</a></p>${paragraph(b.vatNumber)}` }),
            ]),
            block("Stack", { gap: "3xs" }, [title(1), block("Text", { body: links.join("") })]),
          ]),
          block("Stack", { gap: "xs" }, [
            title(2),
            row([block("Text", { body: paragraph(copy.text("span")), tracking: "wide" }), copyButton(0, mail.label), block("Text", { body: `<p><a href="${mail.href}">${escapeHtml(mail.label)}</a></p>` })]),
            row([block("Icon", { icon: "whatsapp", size: "md", tone: "text", framed: false }), block("Icon", { icon: "phone", size: "md", tone: "text", framed: false }), copyButton(1, phone.label), block("Text", { body: `<p><a href="${phone.href}">${escapeHtml(phone.label)}</a></p>` })]),
          ]),
        ]),
      ],
      right: [block("Embed", { url: MAP_URL, title: `${b.line1}, ${b.postalCode} ${b.city}`, radius: "lg" })],
    }),
  ]);
}

