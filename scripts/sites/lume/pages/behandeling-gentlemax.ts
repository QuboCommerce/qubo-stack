import type { DocumentData } from "@qubo/blocks";
import { block, section, type Block } from "../../lib/build";
import { pageCopy } from "../copy";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { contactSection } from "./contact-section";
import { banner, ctaSection, flush, full, inset, mediaShadow, paragraphs, pictureBorder, plainWrap, px, title } from "./treatment-parts";

/** The wave artwork keeps a height of 600px and is cut off where the section is lower. */
const tallWaves = "[data-surface] { min-height: 600px; }";
const photo = `${pictureBorder(0.2)} ${mediaShadow} @media (min-width: 768px) { .qb-media-frame { border-radius: 32px !important; } }`;

const titleFields = { size: { base: 3, md: 4 }, weight: "600", mb: 24 } as const;
const sides = { base: { ml: 24, mr: 24 }, md: { ml: 32, mr: 32 } };
const halves = { gap: { base: "sm", lg: "md" }, alignItems: "center", leftEntrance: { entrance: "slide-start" }, tune: { base: { width: full, maxWidth: px(1300), ml: "auto", mr: "auto" } } };
const column = { ...inset(24, 576), md: { width: px(427.5), ml: "auto", mr: "auto" } };

export async function treatment(kit: MediaKit): Promise<DocumentData> {
  const copy = await pageCopy("behandeling-gentlemax");
  const at = (name: string) => copy(name);
  const [hero, what, device, why, media, cta] = ["hero", "what", "gentlemax", "why", "media", "cta"].map(at) as ReturnType<typeof copy>[];

  const card = (anchorId: string, corners: { top: boolean; bottom: boolean }, chrome: Record<string, unknown>, children: Block[], css = "") =>
    section("Section", { align: "top-left", gap: "none", section: { scheme: "cream", shape: "card", width: "full", corners, anchorId, ...chrome }, tune: flush, css: `${plainWrap} ${css}` }, children);

  /** A narrow column of text in the middle of the card. */
  const reading = (name: string, corners: { top: boolean; bottom: boolean }, chrome: Record<string, unknown> = {}, extra = 0) => {
    const text = copy(name);
    return card(name, corners, { spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, ...chrome }, [
      block("Stack", { gap: "none", tune: { ...column, md: { ...column.md, mb: extra } } }, [title(text.text("h2"), titleFields), ...paragraphs(text.all("p"))]),
    ]);
  };
  const waves = (surface: string) => ({ background: { surface } });

  return toDocument("lume-behandeling-gentlemax", [
    banner({ anchorId: "hero", height: 400, glow: 0.5, title: hero!.text("h1"), titleGap: 16, text: hero!.text("p"), widths: { md: 374.4, lg: 403.2 } }),
    card(
      "what",
      { top: true, bottom: false },
      { spacingTop: { base: "xl", md: "4xl" }, spacingBottom: { base: "xl", md: "4xl" }, ...waves("waves-medium-top") },
      [
        block("Columns", { ...halves, tune: { ...halves.tune, md: { mt: 8, mb: 8 } } }, {
          left: [block("Stack", { gap: "none", tune: sides }, [title(what!.text("h2"), { ...titleFields, lines: { md: 2, lg: 1 } }), ...paragraphs(what!.all("p"))])],
          right: [
            block("ImageCluster", {
              images: [0, 1].map((i) => ({ image: kit.get(what!.image(i)) })),
              size: "sm",
              spread: 91,
              depth: false,
              hover: "spread",
              tune: {
                base: { width: px(309.4), ml: "auto", mr: "auto", mt: 34, mb: 3.3, scale: 1.105, x: 6 },
                md: { mt: 0, mb: 0, scale: 1.206 },
                xl: { scale: 1.407, x: 7 },
                "2xl": { scale: 1.507, x: 8 },
              },
            }),
          ],
        }),
      ],
      tallWaves,
    ),
    reading("process", { top: false, bottom: false }),
    reading("sessions", { top: false, bottom: true }, waves("waves-medium-bottom"), 16),
    banner({ anchorId: "gentlemax", height: 400, glow: 0.5, title: device!.text("h2"), titleBreaks: { md: [1] }, level: "h2", titleGap: 16, text: device!.text("p"), widths: { md: 374.4, lg: 374.4 } }),
    card(
      "why",
      { top: true, bottom: false },
      { spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, ...waves("waves-medium-top") },
      [
        block("Columns", { ...halves, tune: { ...halves.tune, md: { mt: 16, mb: 16 } } }, {
          left: [block("Stack", { gap: "none", tune: sides }, [title(why!.text("h2"), { ...titleFields, lines: { base: 2, md: 3, lg: 2 } }), ...paragraphs(why!.all("p"))])],
          right: [block("Image", { image: kit.get(why!.image()), radius: "lg", tune: { base: { width: px(300), ml: "auto", mr: "auto", mt: 48, mb: 0.3 }, md: { mb: 0 } } })],
        }),
      ],
      `${tallWaves} ${photo}`,
    ),
    reading("comfort", { top: false, bottom: false }),
    card(
      "media",
      { top: false, bottom: false },
      { spacingTop: "lg", spacingBottom: "lg" },
      [block("Image", { image: kit.get(media!.image()), radius: "lg", tune: { base: { ml: 24, mr: 24 }, lg: { width: px(800), ml: "auto", mr: "auto" } } })],
      photo,
    ),
    ctaSection({
      title: cta!.text("h2"),
      titleFields: { size: { base: 3, md: 4 } },
      titleGap: 16,
      text: cta!.text("p"),
      textFields: { leading: "normal", tune: { base: { maxWidth: px(512) } } },
      buttons: [cta!.text("button"), cta!.text("button", 1)],
      links: [{ label: cta!.text("div"), slug: "blog" }],
      section: { spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, background: { surface: "waves-subtle-bottom" } },
      extra: 16,
    }),
    await contactSection("behandeling-gentlemax", { top: 0 }),
  ]);
}
