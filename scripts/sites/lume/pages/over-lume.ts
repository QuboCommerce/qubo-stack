import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { escapeHtml, pageCopy } from "../copy";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { contactSection } from "./contact-section";
import { copyText, ctaSection, flush, full, inset, paragraphs, plainWrap, px, title } from "./treatment-parts";

/** The theme has no spotlight in the middle of a section, only one attached to the page; sections that need their own paint the canvas over that one. */
const onCanvas = { scheme: "canvas", shape: "band", width: "full", background: { surface: "grain-sand" } };
const spotlight = (at: string, alpha: number) => `background-image: radial-gradient(circle at ${at}, rgb(162 121 96 / ${alpha}), transparent 70%);`;

/** The largest type step is 48px; this title is 60px. */
const heroCss = `
${spotlight("center", 0.5)}
@media (min-width: 768px) { h1 { font-size: 60px !important; } }
`;

const pictureBorder = (alpha: number) => `.qb-image { border: 2px solid rgb(138 107 90 / ${alpha}); box-sizing: border-box; border-radius: inherit; }`;
const technologyCss = `border-radius: 24px 24px 0 0 !important; border-top: 1px solid rgb(162 121 96 / 0.1); ${pictureBorder(0.2)} ${plainWrap}`;

/** The gallery has one grid: the first photo takes a full row in a frame of fixed height, the others are its thumbnails. */
const clinicCss = `
${spotlight("center", 0.3)}
.qb-section-header { gap: 16px; max-width: none; margin-bottom: 40px; padding-inline: 12px; }
.qb-section-header h2 { font-size: 30px !important; line-height: 36px; font-weight: 500; text-shadow: 2px 2px 8px rgb(0 0 0 / 0.25); }
.qb-section-header p { max-width: 576px; font-size: 16px; line-height: 24px; color: rgb(250 241 226 / 0.9); text-shadow: 2px 1px 1px rgb(0 0 0 / 0.1); }
.qb-gallery { --frame: 520px; --thumb: 56px; grid-template-columns: repeat(5, var(--thumb)); justify-content: center; gap: 32px 8px !important; padding: 0 12px 8px; }
.qb-gallery > li { height: calc(var(--thumb) * 1.2857); margin-top: 8px; }
.qb-gallery > li:first-child { grid-column: 1 / -1; justify-self: center; display: grid; place-items: center; width: calc(100vw - 24px); height: var(--frame); margin: 0; }
.qb-gallery > li:first-child img { display: block; width: auto; max-width: 100%; max-height: var(--frame); margin: auto; border-radius: 32px; outline: 2px solid rgb(250 241 226 / 0.4); outline-offset: -2px; box-shadow: 0 0 30px rgb(255 255 255 / 0.45); }
.qb-gallery > li:not(:first-child) :is(img, figure, button) { height: 100%; aspect-ratio: auto; border-radius: 12px; }
.qb-gallery > li:nth-child(2) { scale: 1.04; }
.qb-gallery > li:nth-child(2) img { box-shadow: 0 0 0 2px rgb(250 241 226); }
.qb-gallery > li:nth-child(n + 3) { opacity: 0.6; }
.qb-gallery > li:nth-child(n + 3) img { box-shadow: 0 0 0 1px rgb(250 241 226 / 0.25); }
@media (min-width: 640px) { .qb-gallery { --frame: 560px; --thumb: 64px; column-gap: 12px !important; } }
@media (min-width: 768px) { padding-block: 80px; .qb-section-header h2 { font-size: 36px !important; line-height: 40px; } .qb-gallery { --frame: 620px; --thumb: 76px; } .qb-gallery > li { height: 96px; } }
@media (min-width: 1024px) { .qb-gallery { --frame: 700px; } }
`;

const valuesCss = `
${spotlight("top", 0.3)}
box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.05);
${plainWrap}
.qb-box { height: 100%; background: linear-gradient(to bottom right, rgb(162 121 96 / 0.4), rgb(162 121 96 / 0.2)); box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.05); }
.qb-icon { display: grid; place-items: center; width: 64px; height: 64px; padding: 0; border-radius: 16px; background: rgb(250 241 226 / 0.2); }
.qb-icon svg { width: 32px; height: 32px; }
@media (min-width: 1024px) { .qb-grid { gap: 32px !important; } }
`;

export async function overLume(kit: MediaKit): Promise<DocumentData> {
  const copy = await pageCopy("over-lume");
  const picture = (name: string) => kit.get(name);
  const hero = copy("hero");
  const story = copy("story");
  const clinic = copy("clinic");
  const values = copy("values");
  const technology = copy("technology");
  const cta = copy("cta");

  const device = "GentleMax Pro Plus";
  const [intro, ...rest] = technology.all("p");
  const withDevice = `<p>${escapeHtml(intro!).replace(device, `<strong>${device}</strong>`)}</p>`;

  const card = (i: number, icon: string) =>
    block("Container", { padding: "md", radius: "lg", surface: "", gap: "none" }, [
      block("Stack", { gap: "none", align: "top", tune: { base: { width: full } } }, [
        block("Icon", { icon, size: "lg", tone: "text", framed: true, tune: { base: { mb: 16 } } }),
        title(values.text("h3", i), { level: "h3", size: { base: 2 }, font: "body", weight: "600", align: "center", mb: 8 }),
        copyText(values.text("p", i + 1), { size: "-1", tone: "70", align: "center" }),
      ]),
    ]);

  return toDocument("lume-over-lume", [
    section("Section", { align: "top", gap: "none", section: { ...onCanvas, spacingTop: { base: "3xl", md: "4xl" }, spacingBottom: { base: "3xl", md: "4xl" }, anchorId: "hero" }, css: heroCss }, [
      block("Heading", { text: hero.text("h1"), level: "h1", size: { base: "5", md: "6" }, weight: "500", leading: "tight", shadow: "soft", align: "center", balance: false, tune: { base: { mb: 32 } } }),
      copyText(hero.text("p"), { size: { base: "1", md: "2" }, tone: "90", align: "center", tune: { base: { ml: 24, mr: 24, maxWidth: px(672) } } }),
    ]),
    section("Section", { align: "top-left", gap: "none", section: { scheme: "cream", shape: "card", width: "full", spacingTop: { base: "xl", sm: "2xl", md: "3xl" }, spacingBottom: { base: "xl", sm: "2xl", md: "3xl" }, anchorId: "story", background: { surface: "waves-full-top" } }, tune: flush, css: `${pictureBorder(0.3)} ${plainWrap}` }, [
      block("Columns", { gap: { base: "xl", lg: "2xl" }, alignItems: "center", reverseOnMobile: true, leftEntrance: { entrance: "slide-start" }, rightEntrance: { entrance: "slide-end" }, tune: inset(24, 952) }, {
        left: [
          block("Stack", { gap: "none" }, [
            title(story.text("h2"), { size: { base: 4, md: 5 }, weight: "600", italic: "on", mb: 24 }),
            ...paragraphs(story.all("p"), { tone: "80" }),
          ]),
        ],
        right: [block("Image", { image: picture(story.image()), radius: "lg", tune: { base: { ml: 8, mr: 8 }, sm: { ml: 128, mr: 128 }, md: { ml: 0, mr: 0 } } })],
      }),
    ]),
    section("Gallery", {
      header: { title: clinic.text("h2"), intro: clinic.text("p"), align: "center", titleSize: "5" },
      images: [0, 1, 2, 3, 4, 5].map((i) => ({ image: picture(clinic.image(i)) })),
      layout: "grid",
      columns: { base: 5, md: 5, lg: 5 },
      aspect: "auto",
      radius: "md",
      lightbox: true,
      section: { ...onCanvas, spacingTop: "xl", spacingBottom: "xl", anchorId: "clinic" },
      css: clinicCss,
    }),
    section("Section", { align: "top-left", gap: "none", section: { ...onCanvas, spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "values" }, css: valuesCss }, [
      block("Stack", { gap: "none", align: "top", tune: { base: { width: full } } }, [
        title(values.text("h2"), { size: { base: 4, md: 5 }, weight: "600", shadow: "soft", align: "center", mb: 16 }),
        copyText(values.text("p"), { leading: "normal", tone: "80", align: "center", tune: { base: { mb: 48 }, md: { mb: 64 } } }),
      ]),
      block("Grid", { columns: { base: 1, sm: 2, md: 2, lg: 4 }, gap: "md", itemEntrance: { entrance: "rise" }, tune: inset(24, 952) }, [card(0, "sparkles"), card(1, "heart"), card(2, "badge-check"), card(3, "user")]),
    ]),
    section("Section", { align: "top-left", gap: "none", section: { scheme: "cream", shape: "card", width: "full", corners: { top: true, bottom: false }, spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "technology" }, tune: flush, css: technologyCss }, [
      block("Columns", { gap: { base: "xl", lg: "2xl" }, alignItems: "center", rightEntrance: { entrance: "slide-end" }, tune: inset(24, 1104, "xl") }, {
        left: [block("Image", { image: picture(technology.image()), radius: "lg", tune: { base: { width: px(300), ml: "auto", mr: "auto" } } })],
        right: [
          block("Stack", { gap: "none", align: { base: "top", md: "top-left" } }, [
            title(technology.text("h2"), { size: { base: 4, md: 5 }, weight: "600", italic: "on", mb: 24, tune: { base: { width: full } } }),
            ...paragraphs([withDevice, ...rest], { tone: "80" }),
            block("Button", { label: technology.text("button"), link: { kind: "url", value: "/behandeling-gentlemax#gentlemax" }, buttonStyle: "outline", emphasis: "outline", font: "heading", size: "md", tune: { base: { mt: 32, width: px(260.75), minHeight: px(48) } } }),
          ]),
        ],
      }),
    ]),
    ctaSection({
      title: cta.text("h2"),
      titleFields: { size: { base: 4, md: 5 } },
      titleGap: 24,
      text: cta.text("p"),
      textFields: { tune: { base: { maxWidth: px(672) } } },
      buttons: [cta.text("button"), cta.text("button", 1)],
      links: [{ label: cta.text("a"), slug: "contact" }, { label: cta.text("a", 1), slug: "blog" }],
      section: { spacingTop: "2xl", spacingBottom: "2xl", background: { surface: "waves-medium-bottom" } },
      extra: 16,
    }),
    await contactSection("over-lume"),
  ]);
}
