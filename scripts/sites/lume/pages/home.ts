import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { pageLink, readJson } from "../content";
import { breaks, pageCopy, paragraph } from "../copy";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { full, plainWrap, px, spotlight } from "./treatment-parts";

type HandKept = { manual: { authorName: string; rating: number; text: string; relativeTime: string; source: string }[] };

/** Bare sections keep the page gutter of the cards. */
const gutter = { base: {}, sm: { ml: 40, mr: 40 }, lg: { ml: 72, mr: 72 }, xl: { ml: 96, mr: 96 }, "2xl": { ml: 128, mr: 128 } };

/** Cards on this page stand 64 px apart and keep one corner radius; the theme steps both with the width. */
const apart = { base: { mt: 64 } };
const cardCss = "border-radius: 24px !important;";

/**
 * One glow lies over the whole page, cards excepted. The section does not hold its own
 * absolute children here, so the layer measures itself against the page.
 * The theme's buttons are shorter than the live ones, and links have no weight or padding.
 */
const heroCss = `
position: static;
&::before { content: ""; position: absolute; z-index: -1; inset: 0; pointer-events: none; ${spotlight("center 35%", 0.5)} }
${plainWrap}
.qb-container { padding-inline: 24px; }
.qb-button { min-height: 62px; padding: 0 33px; line-height: 28px; letter-spacing: -0.45px; }
.qb-button[data-emphasis="link"] { min-height: 60px; padding: 0 24px; font-weight: 400; font-style: italic; letter-spacing: normal; opacity: 0.9; text-underline-offset: 4px; }
p { line-height: 1.5; }
@media (min-width: 768px) { p { line-height: 28px; } }
`;
const treatmentsCss = `
${cardCss}
${plainWrap}
.qb-button:not([data-emphasis="link"]) { box-shadow: none; }
.qb-container { padding-inline: 12px !important; }
@media (min-width: 1024px) { .qb-container { padding-inline: 0 !important; } }
.qb-button { flex: none; min-height: 50px; padding: 0 21px; line-height: 24px; letter-spacing: -0.4px; }
.qb-button[data-emphasis="link"] { min-height: 48px; padding: 0 20px; font-weight: 400; letter-spacing: normal; opacity: 0.8; text-underline-offset: 4px; }
@media (min-width: 768px) { h2 { line-height: 40px; } }
@media (min-width: 1024px) { h2 { line-height: 48px; } }
@media (min-width: 1024px) and (max-width: 1279px) { .qb-cluster-card:nth-child(2) { --qb-slot-z: 0.01 !important; } }
`;
/** One card height, buttons in the middle and a bold title that grows: none of them has a field. */
const reviewsCss = `
${cardCss}
.qb-container { padding-inline: 16px; }
.qb-section-header { max-width: 36rem; margin-bottom: 48px; gap: 12px; }
.qb-section-header p { font-size: 16px; line-height: 24px; opacity: 0.6; }
.qb-section-header .qb-heading { text-wrap: wrap; font-size: 30px !important; font-weight: 700; line-height: 36px; }
@media (min-width: 768px) { .qb-section-header .qb-heading { font-size: 36px !important; line-height: 40px; } }
.qb-review { height: 300px; }
.qb-reviews-nav { justify-content: center; margin-top: 24px; }
@media (min-width: 768px) { .qb-reviews-nav { margin-top: 32px; } }
`;
/** Side padding per width, a light in two corners, the hairline between the two texts, and the live button height. */
const technologyCss = `
${cardCss}
background-image: radial-gradient(circle at 100% 0, rgb(162 121 96 / 0.12), transparent 38%), radial-gradient(circle at 0 100%, rgb(214 203 191 / 0.25), transparent 25%);
${plainWrap}
.qb-container { padding-inline: 32px; }
.qb-button { min-height: 48px; padding: 0 28px; line-height: 24px; }
.qb-button[data-emphasis="outline"] { border: 1px solid rgb(139 109 92 / 0.7); }
h3 { line-height: 28px; }
strong { color: #8b6d5c; font-weight: 700; }
strong:first-of-type { color: #a27960; font-weight: 600; }
/* The fourth stack is one text with its button, the third holds the two. */
.qb-stack .qb-stack .qb-stack .qb-stack { min-width: 0; }
.qb-stack .qb-stack .qb-stack .qb-stack + .qb-stack { border-top: 1px solid rgb(92 74 61 / 0.15); }
@media (min-width: 768px) {
  .qb-container { padding-inline: 48px; }
  h3 { line-height: 32px; }
  .qb-stack .qb-stack .qb-stack { align-items: stretch !important; }
  .qb-stack .qb-stack .qb-stack .qb-stack { flex: 1 1 0; align-items: center !important; }
  .qb-stack .qb-stack .qb-stack .qb-stack + .qb-stack { border-top: 0; border-left: 1px solid rgb(92 74 61 / 0.15); padding-left: 32px; }
}
@media (min-width: 1024px) { .qb-container { padding-inline: 64px; } }
@media (min-width: 1280px) {
  .qb-stack .qb-stack .qb-stack .qb-stack { flex: none; align-items: flex-start !important; }
  .qb-stack .qb-stack .qb-stack .qb-stack + .qb-stack { border-top: 1px solid rgb(92 74 61 / 0.15); border-left: 0; padding: 32px 0 0; }
}
@media (min-width: 1536px) { h3 { line-height: 36px; } .qb-stack .qb-stack .qb-stack .qb-stack + .qb-stack { margin-top: 8px; } }
`;

export async function home(kit: MediaKit): Promise<DocumentData> {
  const copy = await pageCopy("home");
  const reviews = await readJson<HandKept>("reviews.json");
  const image = (name: string) => ({ image: { ...kit.get(`/images/${name}`), alt: "" } });
  const hero = copy("hero");
  const treatments = copy("treatments");
  const quotes = copy("reviews");
  const technology = copy("technology");

  const [laser, seat, draw] = ["arm-laser.jpg", "woman-seat.jpg", "arm-draw.jpg"].map(image);
  const title = hero.text("h1");
  const treatmentsTitle = treatments.text("h2");

  const segment = (i: number, lines: Parameters<typeof breaks>[1], button: Record<string, unknown>) => {
    const heading = technology.text("h3", i);
    let body = paragraph(technology.text("p", i));
    if (!i) for (const word of ["GentleMax Pro Plus", "alexandriet", "Nd:YAG"]) body = body.replace(word, `<strong>${word}</strong>`);
    return block(
      "Stack",
      {
        gap: "none",
        align: { base: "top", xl: "top-left" },
        tune: { base: { width: full } },
      },
      [
        block("Heading", { text: heading, level: "h3", size: { base: "2", md: "3", "2xl": "4" }, weight: "600", italic: "on", align: "start", wrap: "wrap", breaks: breaks(heading, lines), tune: { base: { width: full, mb: i ? 12 : 16 } } }),
        block("Text", { body, size: { base: "-1", md: "0" }, tone: "80", leading: "relaxed", align: "start", measure: "full", tune: { base: { width: full, mb: i ? 24 : 16 } } }),
        block("Button", { label: technology.text("button", i), size: "md", font: "heading", ...button }),
      ],
    );
  };

  return toDocument(
    "lume-home",
    [
      section("Section", { align: "top", gap: "none", tune: gutter, css: heroCss, section: { width: "content", shape: "bare", spacingTop: "none", spacingBottom: "3xl", anchorId: "hero" } }, [
        block("Heading", { text: title, level: "h1", size: { base: "3", md: "4", xl: "5" }, weight: "600", italic: "on", leading: "relaxed", shadow: "soft", align: "center", wrap: "wrap", breaks: breaks(title, { md: [4], lg: [] }), tune: { base: { mt: 192, mb: 16, maxWidth: { v: 95, u: "vw" } }, sm: { maxWidth: { v: 60, u: "vw" } }, lg: { maxWidth: { v: 70, u: "vw" } } } }),
        block("Text", { body: paragraph(hero.text("p")), size: { base: "0", md: "1" }, align: "center", shadow: "softer", measure: "full", tune: { base: { maxWidth: px(672), mb: 16 } } }),
        block("Text", { body: paragraph(hero.text("p", 1)), size: { base: "0", md: "1" }, italic: "on", align: "center", shadow: "softer", measure: "full", tune: { base: { maxWidth: px(672) } } }),
        block("Stack", { direction: { base: "column", sm: "row" }, gap: "sm", align: "center", tune: { base: { mt: 32 } } }, [
          block("Button", { label: hero.text("button"), link: pageLink("booking"), buttonStyle: "shine", size: "lg" }),
          block("Button", { label: hero.text("a"), link: pageLink("behandeling-gentlemax"), emphasis: "link", size: "lg" }),
        ]),
      ]),
      section("Section", { align: "center", section: { scheme: "cream", shape: "card", width: "full", spacingTop: { base: "xl", md: "2xl" }, spacingBottom: { base: "xl", md: "2xl" }, anchorId: "treatments", background: { surface: "waves-full-both" } }, tune: { base: { mt: 0 } }, css: treatmentsCss }, [
        block("Stack", { direction: { base: "column", lg: "row" }, gap: "lg", align: "center", tune: { base: { width: full } } }, [
          block("Stack", { gap: "none", align: { base: "top", lg: "top-left" }, tune: { base: { width: full }, lg: { maxWidth: full, width: { v: 33.333, u: "%" } } } }, [
            block("Heading", { text: treatmentsTitle, level: "h2", size: { base: "4", md: "5", lg: "6" }, weight: "600", align: { base: "center", lg: "start" }, wrap: "wrap", breaks: breaks(treatmentsTitle, { base: [1, 2], md: [2] }), tune: { base: { mb: 24 }, lg: { ml: 88, width: px(700) } } }),
            block("Text", { body: paragraph(treatments.text("p")), size: { base: "0", md: "1" }, leading: "relaxed", align: { base: "center", lg: "start" }, measure: "full", tune: { base: { mb: 16 }, sm: { width: px(400) }, lg: { ml: 88 }, "2xl": { width: px(500) } } }),
            block("Text", { body: paragraph(treatments.text("p", 1)), size: { base: "0", md: "1" }, leading: "relaxed", align: { base: "center", lg: "start" }, measure: "full", tune: { base: { mb: 24 }, sm: { width: px(400) }, lg: { ml: 88 }, "2xl": { width: px(500) } } }),
            block("Stack", { direction: { base: "column", sm: "row" }, gap: "xs", align: { base: "center", lg: "left" }, tune: { base: {}, lg: { ml: 88, minWidth: px(377) } } }, [
              block("Button", { label: treatments.text("button"), link: pageLink("behandeling-gentlemax"), buttonStyle: "shine", size: "md" }),
              block("Button", { label: treatments.text("a"), link: pageLink("faq"), emphasis: "link", size: "md" }),
            ]),
          ]),
          block("Stack", { gap: "none", align: "center", tune: { base: { width: full, minHeight: px(240), y: 6 }, md: { minHeight: px(480), y: 9 }, lg: { width: { v: 66.667, u: "%" }, minHeight: px(640), x: 105, y: 83 }, xl: { x: 87, y: 92 }, "2xl": { x: 86, y: 93 } } }, [
            block("ImageCluster", { images: [laser, seat, draw], spread: 67, swapDepth: true, drop: { left: 10, right: 30 }, radius: { step: "md" }, shadow: "lg", border: { width: 1 }, rotate: "cycle", tune: { base: { width: px(318) }, md: { width: px(505) }, lg: { hide: true }, xl: { hide: false, width: px(569) }, "2xl": { width: px(693) } } }),
            block("ImageCluster", { images: [seat, laser], spread: 68, drop: { left: 0, right: 10 }, radius: { step: "md" }, shadow: "lg", border: { width: 1 }, tune: { base: { hide: true }, lg: { hide: false, width: px(400) }, xl: { hide: true } } }),
          ]),
        ]),
      ]),
      section("Reviews", {
        header: { title: quotes.text("h2"), intro: quotes.text("p"), align: "center", titleSize: "5" },
        sources: { manual: true, google: false },
        items: reviews.manual.map((r) => ({ quote: r.text, author: r.authorName, rating: r.rating, date: r.relativeTime, source: r.source })),
        layout: "carousel",
        columns: { base: 1, md: 2, lg: 2 },
        autoplay: 5000,
        shuffle: true,
        section: { scheme: "cream", shape: "card", width: "content", spacingTop: "2xl", spacingBottom: "2xl", anchorId: "reviews", background: { surface: "waves-subtle-top" } },
        tune: apart,
        css: reviewsCss,
      }),
      section("Section", { align: "center", section: { scheme: "cream", shape: "card", width: "content", spacingTop: "2xl", spacingBottom: "2xl", anchorId: "technology" }, tune: apart, css: technologyCss }, [
        block("Stack", { direction: { base: "column", "2xl": "row" }, gap: { base: "lg", md: "xl", "2xl": "lg" }, align: "center", tune: { base: { width: full } } }, [
          block("ImageCluster", { images: ["skintype-1.png", "skintype-4.png", "skintype-2.png"].map(image), spread: 91, swapDepth: true, parallax: "soft", radius: { step: "md" }, shadow: "lg", hover: "spread", tune: { base: { width: px(302), mt: 36, mb: 31.7 }, md: { width: px(444), mt: 18, mb: -6 }, lg: { width: px(505), mt: 3.5, mb: -22.3 }, "2xl": { minWidth: px(505), mt: 0, mb: 0, y: 1 } } }),
          block("Stack", { direction: { base: "column", md: "row", xl: "column" }, gap: "lg", align: { base: "center", md: "top" }, tune: { base: { width: full }, md: { mb: 48 }, xl: { mb: 16 }, "2xl": { width: px(498), ml: 6, mt: 16, mb: 64 } } }, [
            segment(0, { md: [3], lg: [5], xl: [], "2xl": [5] }, { link: { kind: "url", value: "/behandeling-gentlemax#gentlemax" }, emphasis: "outline", buttonStyle: "outline" }),
            segment(1, { md: [5], xl: [], "2xl": [5] }, { link: pageLink("blog"), buttonStyle: "solid" }),
          ]),
        ]),
      ]),
    ],
    { headerTone: "light" },
  );
}
