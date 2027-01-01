import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { escapeHtml, pageCopy } from "../copy";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { contactSection } from "./contact-section";
import { copyText, ctaSection, flush, full, inset, paragraphs, px, title } from "./treatment-parts";

/** The theme has no spotlight in the middle of a section, only one attached to the page. */
const spotlight = (at: string, alpha: number) => `background-image: radial-gradient(circle at ${at}, rgb(162 121 96 / ${alpha}), transparent 70%);`;

const pictureBorder = (alpha: number) => `.qb-media-frame { border: 2px solid rgb(138 107 90 / ${alpha}); box-sizing: border-box; }`;

/** Frame of the clinic photos and the strip of thumbnails under it. */
const clinicCss = `
${spotlight("center", 0.3)}
.qb-stack .qb-stack .qb-media-frame { border: 1px solid rgb(250 241 226 / 0.25); box-sizing: border-box; }
.qb-stack .qb-stack .qb-image { width: 100%; height: 100%; object-fit: cover; }
`;

const valuesCss = `
${spotlight("top", 0.3)}
box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.05);
.qb-box { height: 100%; background: linear-gradient(to bottom right, rgb(162 121 96 / 0.4), rgb(162 121 96 / 0.2)); box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.05); }
.qb-icon { display: grid; place-items: center; width: 64px; height: 64px; padding: 0; border-radius: 16px; background: rgb(250 241 226 / 0.2); }
.qb-icon svg { width: 32px; height: 32px; }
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
    section("Section", { align: "top", gap: "none", section: { scheme: "canvas", shape: "bare", width: "full", spacingTop: { base: "3xl", md: "4xl" }, spacingBottom: { base: "3xl", md: "4xl" }, anchorId: "hero" }, css: spotlight("center", 0.5) }, [
      block("Heading", { text: hero.text("h1"), level: "h1", size: { base: "5", md: "6" }, weight: "500", leading: "tight", shadow: "soft", align: "center", balance: false, tune: { base: { mb: 32 }, md: { scale: 1.25, mt: 7.5, mb: 39.5 } } }),
      copyText(hero.text("p"), { size: { base: "1", md: "2" }, tone: "90", align: "center", tune: { base: { ml: 24, mr: 24, maxWidth: px(672) } } }),
    ]),
    section("Section", { align: "top-left", gap: "none", section: { scheme: "cream", shape: "card", width: "full", spacingTop: { base: "xl", sm: "2xl", md: "3xl" }, spacingBottom: { base: "xl", sm: "2xl", md: "3xl" }, anchorId: "story", background: { surface: "waves-full-top" } }, tune: flush }, [
      block("Columns", { gap: { base: "xl", lg: "2xl" }, alignItems: "center", reverseOnMobile: true, leftEntrance: { entrance: "slide-start" }, rightEntrance: { entrance: "slide-end" }, tune: inset(24, 952) }, {
        left: [
          block("Stack", { gap: "none" }, [
            title(story.text("h2"), { size: { base: 4, md: 5 }, weight: "600", italic: "on", mb: 24 }),
            ...paragraphs(story.all("p"), { tone: "80" }),
          ]),
        ],
        right: [block("Image", { image: picture(story.image()), radius: "lg", css: pictureBorder(0.3), tune: { base: { ml: 8, mr: 8 }, sm: { ml: 128, mr: 128 }, md: { ml: 0, mr: 0 } } })],
      }),
    ]),
    section("Section", { align: "top", gap: "none", section: { scheme: "canvas", shape: "bare", width: "full", spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, anchorId: "clinic" }, css: clinicCss }, [
      block("Stack", { gap: "none", align: "top", tune: { base: {}, md: { mt: 16, mb: 16 } } }, [
        title(clinic.text("h2"), { size: { base: 4, md: 5 }, weight: "500", shadow: "deep", align: "center", mb: 16 }),
        copyText(clinic.text("p"), { leading: "normal", tone: "90", shadow: "softer", align: "center", tune: { base: { ml: 12, mr: 12, mb: 40, maxWidth: px(576) } } }),
        block("Image", { image: picture(clinic.image(0)), radius: "lg", zoom: true, tune: { base: { ml: 12, mr: 12, maxWidth: px(375) }, md: { maxWidth: px(447) }, lg: { maxWidth: px(505) } } }),
        block("Stack", { direction: "row", gap: { base: "2xs", sm: "xs" }, align: "center", tune: { base: { mt: 40, mb: 8 } } },
          [1, 2, 3, 4, 5].map((i) => block("Image", { image: picture(clinic.image(i)), radius: "md", zoom: true, tune: { base: { width: px(56) }, sm: { width: px(64) }, md: { width: px(76) } } }))),
      ]),
    ]),
    section("Section", { align: "top-left", gap: "none", section: { scheme: "canvas", shape: "bare", width: "full", spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "values" }, css: valuesCss }, [
      block("Stack", { gap: "none", align: "top", tune: { base: { width: full } } }, [
        title(values.text("h2"), { size: { base: 4, md: 5 }, weight: "600", shadow: "soft", align: "center", mb: 16 }),
        copyText(values.text("p"), { leading: "normal", tone: "80", align: "center", tune: { base: { mb: 48 }, md: { mb: 64 } } }),
      ]),
      block("Grid", { columns: { base: 1, sm: 2, md: 2, lg: 4 }, gap: "md", itemEntrance: { entrance: "rise" }, tune: inset(24, 952) }, [card(0, "sparkles"), card(1, "heart"), card(2, "badge-check"), card(3, "user")]),
    ]),
    section("Section", { align: "top-left", gap: "none", section: { scheme: "cream", shape: "card", width: "full", corners: { top: true, bottom: false }, spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "technology" }, tune: flush }, [
      block("Columns", { gap: { base: "xl", lg: "2xl" }, alignItems: "center", rightEntrance: { entrance: "slide-end" }, tune: inset(24, 1104, "xl") }, {
        left: [block("Image", { image: picture(technology.image()), radius: "lg", css: pictureBorder(0.2), tune: { base: { width: px(300), ml: "auto", mr: "auto" } } })],
        right: [
          block("Stack", { gap: "none", align: { base: "top", md: "top-left" } }, [
            title(technology.text("h2"), { size: { base: 4, md: 5 }, weight: "600", italic: "on", mb: 24, tune: { base: { width: full } } }),
            ...paragraphs([withDevice, ...rest], { tone: "80" }),
            block("Button", { label: technology.text("button"), link: { kind: "url", value: "/behandeling-gentlemax#gentlemax" }, buttonStyle: "outline", emphasis: "outline", font: "heading", size: "md", tune: { base: { mt: 32 } } }),
          ]),
        ],
      }),
    ]),
    ctaSection({
      title: cta.text("h2"),
      titleFields: { size: { base: 4, md: 5 }, lines: { base: 2, sm: 1 } },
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
