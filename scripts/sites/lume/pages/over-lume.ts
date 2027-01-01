import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { escapeHtml, pageCopy } from "../copy";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { contactSection } from "./contact-section";
import { copyText, ctaSection, firstCard, full, inset, lead, onLight, paragraphs, pictureFrame, px, title } from "./treatment-parts";

/** A file smaller than the frame does not grow to fill it, hence the height of the first picture. The large picture has a fixed frame, a fine edge and a glow, the thumbnails stand upright, and title and intro are smaller than a section's: none of them has a field. */
const clinicCss = `
.qb-section-header { max-width: none; gap: 16px; margin-bottom: 40px; padding-inline: 12px; }
.qb-section-header h2 { line-height: 36px; text-shadow: 2px 2px 8px rgb(0 0 0 / 0.25); }
.qb-section-header p { max-width: 576px; font-size: 16px; line-height: 24px; text-shadow: 2px 1px 1px rgb(0 0 0 / 0.1); }
.qb-spotlight { --frame: 520px; gap: 36px !important; }
.qb-spotlight-stage { padding-inline: 12px; }
.qb-spotlight-stage figure > button { aspect-ratio: auto; height: var(--frame); max-height: none; }
.qb-spotlight-stage img { box-sizing: border-box; border: 2px solid rgb(250 241 226 / 0.4); box-shadow: 0 0 30px rgb(255 255 255 / 0.45); }
.qb-spotlight-stage figure:first-child img { height: min(var(--frame), (100vw - 28px) * 1.3896 + 4px) !important; }
.qb-spotlight-thumbs { padding-bottom: 8px; }
.qb-spotlight-thumbs a { width: 56px; aspect-ratio: 7 / 9; border-radius: 12px; box-shadow: 0 0 0 1px rgb(250 241 226 / 0.25); }
.qb-spotlight-thumbs a[aria-current] { scale: 1.04; outline: 2px solid var(--qb-text); outline-offset: 0; }
@media (min-width: 640px) { .qb-spotlight { --frame: 560px; } .qb-spotlight-thumbs { gap: 12px; } .qb-spotlight-thumbs a { width: 64px; } }
@media (min-width: 768px) { .qb-section-header h2 { font-size: 36px !important; line-height: 40px; } .qb-spotlight { --frame: 620px; } .qb-spotlight-thumbs a { width: 76px; aspect-ratio: 76 / 96; } }
@media (min-width: 1024px) { .qb-spotlight { --frame: 700px; } }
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

  /** A see-through tile with its icon on a paler square. */
  const card = (i: number, icon: string) =>
    block("Container", { scheme: "canvas", surface: "tile-warm", padding: "md", radius: { step: "lg" }, gap: "none" }, [
      block("Stack", { gap: "none", align: "top", tune: { base: { width: full } } }, [
        block("Container", { scheme: "canvas", surface: "tile-pale", padding: "sm", radius: { step: "md" }, gap: "none", tune: { base: { width: px(64), minHeight: px(64), mb: 16 } } }, [
          block("Icon", { icon, size: "lg", tone: "text", framed: false, tune: { base: { ml: 1, mt: 1, scale: 1.07 } } }),
        ]),
        title(values.text("h3", i), { level: "h3", size: { base: 2 }, font: "body", weight: "600", align: "center", mb: 8 }),
        copyText(values.text("p", i + 1), { size: "-1", tone: "70", align: "center" }),
      ]),
    ]);

  return toDocument("lume-over-lume", [
    section("Section", { align: "top", gap: "none", section: { ...onLight("spotlight-center"), spacingTop: { base: "3xl", md: "4xl" }, spacingBottom: { base: "3xl", md: "4xl" }, anchorId: "hero" } }, [
      block("Heading", { text: hero.text("h1"), level: "h1", size: { base: "5", md: "7" }, weight: "500", leading: "tight", shadow: "soft", align: "center", wrap: "wrap", tune: { base: { mb: 32 } } }),
      lead(hero.text("p"), { leading: "relaxed", tone: "90", tune: { base: { ml: 24, mr: 24, maxWidth: px(672) } } }),
    ]),
    section("Section", { align: "top-left", gap: "none", ...firstCard, section: { ...firstCard.section, spacingTop: { base: "xl", sm: "2xl", md: "3xl" }, spacingBottom: { base: "xl", sm: "2xl", md: "3xl" }, anchorId: "story", background: { surface: "waves-full-top" } } }, [
      block("Columns", { gap: { base: "xl", lg: "2xl" }, alignItems: "center", reverseOnMobile: true, leftEntrance: { entrance: "slide-start" }, rightEntrance: { entrance: "slide-end" }, tune: inset(24, 952) }, {
        left: [
          block("Stack", { gap: "none" }, [
            title(story.text("h2"), { size: { base: 4, md: 5 }, weight: "600", italic: "on", mb: 24 }),
            ...paragraphs(story.all("p"), { tone: "80" }),
          ]),
        ],
        right: [block("Image", { image: picture(story.image()), radius: { step: "lg" }, ...pictureFrame(30), tune: { base: { ml: 8, mr: 8, mb: -0.3 }, sm: { ml: 128, mr: 128 }, md: { ml: 0, mr: 0, mb: -0.2 }, lg: { mb: 0 } } })],
      }),
    ]),
    section("Gallery", {
      header: { title: clinic.text("h2"), intro: clinic.text("p"), align: "center", titleSize: "4" },
      images: [1, 2, 3, 4, 5].map((i) => ({ image: picture(clinic.image(i)) })),
      layout: "spotlight",
      aspect: "auto",
      radius: { step: "xl" },
      lightbox: true,
      css: clinicCss,
      section: { ...onLight("spot-center-soft"), spacingTop: { base: "xl", md: "2xl-3xl" }, spacingBottom: { base: "xl", md: "2xl-3xl" }, anchorId: "clinic" },
    }),
    section("Section", { align: "top-left", gap: "none", section: { ...onLight("spot-top"), spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "values" } }, [
      block("Stack", { gap: "none", align: "top", tune: { base: { width: full } } }, [
        title(values.text("h2"), { size: { base: 4, md: 5 }, weight: "600", shadow: "soft", align: "center", mb: 16 }),
        copyText(values.text("p"), { leading: "normal", tone: "80", align: "center", tune: { base: { mb: 48 }, md: { mb: 64 } } }),
      ]),
      block("Grid", { columns: { base: 1, sm: 2, md: 2, lg: 4 }, gap: { base: "md", lg: "lg" }, itemEntrance: { entrance: "rise" }, tune: inset(24, 952) }, [card(0, "sparkles"), card(1, "heart"), card(2, "badge-check"), card(3, "user")]),
    ]),
    section("Section", { align: "top-left", gap: "none", ...firstCard, section: { ...firstCard.section, corners: { top: true, bottom: false }, radius: { base: { px: 24 } }, spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "technology" } }, [
      block("Columns", { gap: { base: "xl", lg: "2xl" }, alignItems: "center", rightEntrance: { entrance: "slide-end" }, tune: { ...inset(24, 1104, "xl"), base: { ml: 24, mr: 24, mt: 1 } } }, {
        left: [block("Image", { image: picture(technology.image()), radius: { step: "lg" }, ...pictureFrame(20), tune: { base: { width: px(300), ml: "auto", mr: "auto" } } })],
        right: [
          block("Stack", { gap: "none", align: { base: "top", md: "top-left" } }, [
            title(technology.text("h2"), { size: { base: 4, md: 5 }, weight: "600", italic: "on", mb: 24, tune: { base: { width: full } } }),
            ...paragraphs([withDevice, ...rest], { tone: "80" }),
            block("Button", { label: technology.text("button"), link: { kind: "url", value: "/behandeling-gentlemax#gentlemax" }, buttonStyle: "quiet", emphasis: "outline", font: "heading", size: "xl", tune: { base: { mt: 32, width: px(260.75) } } }),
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
