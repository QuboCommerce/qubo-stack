import type { DocumentData } from "@qubo/blocks";
import { block, section, type Block } from "../../lib/build";
import { pageCopy } from "../copy";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { contactSection } from "./contact-section";
import { banner, copyText, ctaSection, exactLines, flush, full, inset, mediaShadow, plainWrap, px, title, turnedWaves } from "./treatment-parts";

const flat = { top: false, bottom: false };

export async function laserRemoval(kit: MediaKit): Promise<DocumentData> {
  const copy = await pageCopy("laser-removal");
  const [hero, results, safe, skin, cta] = ["hero", "results", "safe", "skin", "cta"].map((name) => copy(name)) as ReturnType<typeof copy>[];

  const video = (file: string, tune: Record<string, unknown>, fields: Record<string, unknown> = {}) =>
    block("Video", { video: kit.get(`/videos/${file}.webm`), mode: "player", controls: "none", autoplay: true, loop: true, radius: { step: "lg" }, tune, ...fields });
  const wideVideo = { base: { ml: 16, mr: 16 }, sm: { ml: 32, mr: 32 }, md: { ml: 64, mr: 64 }, lg: { width: px(744), ml: "auto", mr: "auto" } };
  const withSpace = (mt: number, md: number, mb = 0) => ({ ...wideVideo, base: { ...wideVideo.base, mt, mb }, md: { ...wideVideo.md, mt: md } });

  const card = (anchorId: string, chrome: Record<string, unknown>, children: Block[], css = "") =>
    section("Section", { align: "top-left", gap: "none", section: { scheme: "cream", shape: "card", width: "full", corners: flat, anchorId, spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, ...chrome }, tune: flush, css: `${plainWrap} ${mediaShadow} ${css}` }, children);

  const line = results!.text("h3").replace(/\s+/g, " ");
  const lineTitle = { level: "h3", size: { base: 3, md: 4 }, weight: "700", italic: "on", shadow: "soft" } as const;

  return toDocument("lume-laser-removal", [
    banner({ anchorId: "hero", height: 450, glow: 0.4, title: hero!.text("h1"), titleBreaks: { base: [5], md: [2, 3, 5], lg: [3, 5] }, titleGap: 24, text: hero!.text("p"), textFields: { tracking: "wide" }, widths: { md: 499.2, lg: 700 } }),
    card(
      "results",
      { background: { surface: "waves-full-top" } },
      [
        block("Columns", { gap: { base: "md", md: "lg" }, alignItems: "center", reverseOnMobile: true, tune: { base: { ml: 24, mr: 24 }, md: { mt: 16, mb: 16, ml: 32, mr: 32 }, lg: { width: px(936), ml: "auto", mr: "auto" } } }, {
          left: [
            block("Stack", { gap: "none", tune: { base: { width: { v: 80, u: "%" }, ml: "auto", mr: "auto", mt: 24 }, sm: { width: { v: 65, u: "%" } }, md: { width: { v: 70, u: "%" }, ml: 0, mr: 0, mt: 0 } } }, [
              title(line, { ...lineTitle, italic: "inherit", decor: { preset: "accent", match: line.split(" ").slice(3).join(" "), ranges: [] }, mb: 24, exact: true, tune: { base: { width: full } }, align: { base: "center", md: "start" }, breaks: { base: [3] } }),
              copyText(results!.text("p"), { leading: "normal", align: { base: "center", md: "start" } }),
            ]),
          ],
          right: [video("laser-benefits", { base: { mt: 32 }, md: { mt: 0 } }, { poster: kit.get("/videos/laser-benefits.png") })],
        }),
      ],
      `${exactLines} .qb-decor { font-style: italic; color: inherit; } @media (min-width: 1024px) { [data-surface] { min-height: 500px; } }`,
    ),
    card("safe", {}, [
      title(safe!.text("h3"), { ...lineTitle, mb: 32, align: "center", tune: { base: { width: full } } }),
      copyText(safe!.text("p"), { align: "center", tune: { ...inset(24, 576), md: { width: px(427.5), ml: "auto", mr: "auto" } } }),
      video("laser-safe", withSpace(32, 64)),
    ]),
    card("skin", { background: { surface: "waves-medium-bottom" } }, [
      title(skin!.text("h3"), { ...lineTitle, mb: 32, align: "center", exact: true, tune: { base: { ml: 16, mr: 16 }, md: { width: full, ml: 0, mr: 0 } } }),
      copyText(skin!.text("p"), { align: "center", tune: { ...inset(16, 543), md: { width: px(544), ml: "auto", mr: "auto" } } }),
      video("laser-skin", withSpace(64, 64, 32)),
    ], `${exactLines} ${turnedWaves} .qb-heading { align-self: stretch; }`),
    ctaSection({
      title: cta!.text("h2"),
      titleFields: { size: { base: 3, md: 4 }, exact: true },
      titleGap: 16,
      text: cta!.text("p"),
      textFields: { leading: "normal", tune: { base: { maxWidth: px(512) } } },
      buttons: [cta!.text("button"), cta!.text("button", 1)],
      links: [{ label: cta!.text("a"), slug: "behandeling-gentlemax" }, { label: cta!.text("a", 1), slug: "blog" }],
      section: { spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" } },
      extra: 16,
    }),
    await contactSection("laser-removal"),
  ]);
}
