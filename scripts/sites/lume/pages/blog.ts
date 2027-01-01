import type { DocumentData } from "@qubo/blocks";
import { block, section, type Block } from "../../lib/build";
import { pageLink } from "../content";
import { pageCopy, paragraph } from "../copy";
import { toDocument } from "../document";
import { onCanvas, plainWrap, px, spotlight } from "./treatment-parts";

const radius = { base: { px: 24 } };
const card = { scheme: "cream", shape: "card", width: "full", gutter: "none", radius };
const bare = { scheme: "canvas", shape: "bare", width: "full", spacingTop: "none", spacingBottom: "none" };

/** The pill around a small label on the canvas. */
const pill = "width: fit-content; padding: 6px 16px; border: 1px solid rgb(255 255 255 / 0.2); border-radius: 999px; background: rgb(255 255 255 / 0.1); color: rgb(250 241 226 / 0.8); font: 500 14px/20px var(--qb-font-body); letter-spacing: 1.4px; text-transform: uppercase;";
const smallPill = "width: fit-content; font-weight: 500; line-height: 16px; letter-spacing: 0.3px; text-transform: uppercase;";
const clamp = (lines: number) => `display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: ${lines}; overflow: hidden;`;

const shineCss = `
${plainWrap}
.qb-button { min-height: 62px; padding: 0 33px; line-height: 28px; letter-spacing: -0.45px; }
.qb-button[data-button-style="shine"] { box-shadow: none; }
.qb-button[data-button-style="shine"], .qb-button[data-button-style="shine"]::after { background: #927361; }
.qb-button[data-emphasis="link"] { min-height: 60px; padding: 0 24px; font-weight: 400; font-style: italic; letter-spacing: normal; opacity: 0.9; text-underline-offset: 4px; }
.qb-prose p { line-height: 24px; }
`;

/** An arrow in a circle in the corner of a card, drawn: the cards have no icon of their own. */
const arrow = (circle: string, colour: string) => `
&::after { content: "→"; position: absolute; right: 24px; bottom: 24px; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: ${circle}; color: ${colour}; font: 400 18px/1 var(--qb-font-body); }
@media (min-width: 768px) { &::after { right: 32px; bottom: 32px; } }`;

/** The cards of the post list have no card style, no place for the category apart from the date and no clamp. */
const postsCss = `
.qb-container { display: flex; flex-direction: column; max-width: 984px; padding-inline: 24px !important; }
.qb-posts-featured { margin: 0 0 48px; }
.qb-section-header { order: 1; margin: 0 0 24px; }
.qb-section-header .qb-heading { font-size: 18px !important; font-weight: 400; font-style: italic; line-height: 28px; letter-spacing: 0.45px; color: rgb(162 121 96 / 0.6); }
.qb-grid { order: 2; gap: 24px !important; }
.qb-container > :not(.qb-posts-featured, .qb-section-header, .qb-grid) { order: 3; }
.qb-card { border-radius: 24px; overflow: hidden; border: 1px solid rgb(162 121 96 / 0.1); background: radial-gradient(circle at top right, rgb(162 121 96 / 0.15), transparent 70%) top right / 50% 50% no-repeat, rgb(250 241 226 / 0.8); ${arrow("rgb(162 121 96 / 0.1)", "#a27960")} }
.qb-card-body { gap: 16px; padding: 24px 24px 69px !important; }
.qb-card .qb-small { ${smallPill} padding: 4px 12px; border-radius: 999px; background: rgb(162 121 96 / 0.1); color: rgb(162 121 96 / 0.9); font-size: 11px; white-space: nowrap; opacity: 1; }
.qb-card .qb-heading { font-size: 20px !important; line-height: 28px; text-wrap: wrap; hyphens: manual; }
.qb-card .qb-heading + p { ${clamp(3)} font-size: 14px; line-height: 20px; color: rgb(92 74 61 / 0.7); opacity: 1; }
.qb-posts-featured .qb-card { border-color: rgb(255 255 255 / 0.2); background: radial-gradient(circle at top right, rgb(250 241 226 / 0.22), transparent 70%) top right / 50% 50% no-repeat, linear-gradient(to bottom right, rgb(255 255 255 / 0.1), transparent), linear-gradient(to bottom right, #b4927f, #a27960); box-shadow: 0 18px 60px -18px rgb(87 75 66 / 0.35), 0 10px 30px -14px rgb(0 0 0 / 0.12); ${arrow("rgb(250 241 226 / 0.15)", "#faf1e2")} }
.qb-posts-featured .qb-card-body { padding: 32px 32px 76px !important; }
.qb-posts-featured .qb-small { border: 1px solid rgb(255 255 255 / 0.15); background: rgb(255 255 255 / 0.1); color: rgb(250 241 226 / 0.9); }
.qb-posts-featured .qb-heading { font-size: 24px !important; line-height: 32px; color: #faf1e2; }
.qb-posts-featured .qb-heading + p { -webkit-line-clamp: none; max-width: 768px; font-size: 16px; line-height: 24px; color: rgb(250 241 226 / 0.85); }
@media (min-width: 768px) {
  .qb-container { max-width: 1000px; padding-inline: 32px !important; }
  .qb-grid { gap: 32px !important; }
  .qb-card .qb-small { font-size: 12px; }
  .qb-card-body { padding: 32px 32px 76px !important; }
  .qb-card .qb-heading { font-size: 24px !important; line-height: 32px; }
  .qb-card .qb-heading + p { font-size: 16px; line-height: 24px; }
  .qb-posts-featured .qb-card-body { padding: 48px 48px 92px !important; }
  .qb-posts-featured .qb-heading { font-size: 36px !important; line-height: 40px; }
  .qb-posts-featured .qb-heading + p { font-size: 18px; line-height: 28px; }
}
`;

const shine = (label: string) => block("Button", { label, link: pageLink("booking"), buttonStyle: "shine", size: "lg" });

/** The list of posts. */
export async function blog(): Promise<DocumentData> {
  const page = await pageCopy("blog");
  const [hero, posts, cta] = [page("hero"), page("posts"), page("cta")];
  return toDocument(
    "lume-blog",
    [
      section("Section", { align: "top", gap: "none", section: { ...onCanvas, spacingTop: "3xl", spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "hero" }, css: `${spotlight("center", 0.5)} ${plainWrap} padding-top: 96px; @media (min-width: 768px) { padding-top: 128px; } .qb-badge { ${pill} } h1 { line-height: 1.25 !important; } @media (min-width: 1024px) { h1 { font-size: 60px !important; } } .qb-prose p { line-height: 24px; } @media (min-width: 768px) { .qb-prose p { line-height: 28px; } }` }, [
        block("Badge", { text: hero.text("span"), tone: "outline", tune: { base: { mb: 24 } } }),
        block("Heading", { text: hero.text("h1"), level: "h1", size: { base: "4", md: "6" }, weight: "600", italic: "on", shadow: "soft", align: "center", wrap: "wrap", tune: { base: { ml: 24, mr: 24, mb: 24, maxWidth: px(896) } } }),
        block("Text", { body: paragraph(hero.text("p")), size: { base: "0", md: "1" }, tone: "90", shadow: "softer", align: "center", measure: "full", tune: { base: { ml: 24, mr: 24, maxWidth: px(672) } } }),
      ]),
      section("PostList", {
        header: { title: posts.text("h2", 1), intro: "", eyebrow: "", align: "start" },
        layout: "featured-first",
        limit: 12,
        columns: { base: 1, md: 2, lg: 2 },
        showCover: false,
        showCategory: true,
        showReadingTime: false,
        section: { ...card, spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "posts", background: { surface: "waves-medium-top" } },
        tune: { base: { mt: -24, mb: 0 } },
        css: postsCss,
      }),
      section("Section", { align: "top", gap: "none", section: { ...onCanvas, spacingTop: "2xl", spacingBottom: "2xl", anchorId: "cta" }, css: shineCss }, [
        block("Heading", { text: cta.text("h2"), level: "h2", size: { base: "3", md: "5" }, weight: "700", italic: "on", shadow: "soft", align: "center", wrap: "wrap", tune: { base: { mt: 1.6, mb: 17.6 }, md: { mt: -1.6, mb: 14.4 } } }),
        block("Text", { body: paragraph(cta.text("p")), tone: "90", align: "center", shadow: "softer", measure: "full", tune: { base: { ml: 24, mr: 24, maxWidth: px(512), mb: 32 } } }),
        shine(cta.text("button")),
      ]),
    ],
    { headerTone: "light" },
  );
}

/** The first paragraph is the lead, with a short rule under it. Text sizes follow the live page, which steps them at the medium width. */
const bodyCss = `
.qb-container { padding-inline: 24px !important; }
.qb-article-body { max-width: 768px !important; }
.qb-article-body > * { margin: 0 !important; }
.qb-article-body > p { margin-bottom: 24px !important; font-size: 16px; line-height: 1.625; color: rgb(92 74 61 / 0.8); text-wrap: wrap; }
.qb-article-body > :is(h2, h3) { margin: 40px 0 16px !important; font-size: 20px; line-height: 28px; font-weight: 500; text-wrap: wrap; }
.qb-article-body > p:first-child { margin-bottom: 74px !important; position: relative; font-size: 18px; font-weight: 500; color: inherit; }
.qb-article-body > p:first-child::after { content: ""; position: absolute; left: 0; bottom: -34px; width: 64px; height: 2px; background: rgb(162 121 96 / 0.3); }
.qb-article-body > p:first-child + h2 { margin-top: 0 !important; }
.qb-article-body > :last-child { margin-bottom: 0 !important; }
.qb-surface-layer { bottom: auto !important; height: 256px; }
@media (min-width: 768px) {
  padding-top: 80px;
  .qb-container { padding-inline: 32px !important; }
  .qb-article-body > p { font-size: 18px; }
  .qb-article-body > :is(h2, h3) { font-size: 24px; line-height: 32px; }
  .qb-article-body > p:first-child { font-size: 20px; }
}
`;

const shareCss = `
.qb-container { max-width: 816px; padding-inline: 24px !important; }
.qb-container > .qb-stack { padding-top: 32px; border-top: 1px solid rgb(162 121 96 / 0.2); }
.qb-stack .qb-stack { width: 100%; justify-content: space-between !important; }
@media (min-width: 1024px) { .qb-stack .qb-stack { justify-content: flex-start !important; } }
.qb-button { min-height: 36px; padding: 8px 16px; border: 0; border-radius: 999px; background: rgb(162 121 96 / 0.1); color: #a27960; font: 400 14px/20px var(--qb-font-body); }
@media (min-width: 768px) { padding-bottom: 80px; .qb-container { max-width: 832px; padding-inline: 32px !important; } }
`;

const relatedCss = `
.qb-container { max-width: 1000px; padding-inline: 24px !important; }
.qb-section-header { margin-bottom: 32px; }
.qb-section-header .qb-heading { font-size: 24px !important; font-weight: 700; font-style: italic; line-height: 32px; }
.qb-grid { gap: 24px !important; }
.qb-card { border: 1px solid rgb(162 121 96 / 0.1); border-radius: 16px; overflow: hidden; background: #faf1e2; color: #5c4a3d; }
.qb-card-body { gap: 0; padding: 24px !important; }
.qb-card .qb-small { ${smallPill} margin: 3px 0 12px; padding: 2px 8px; border-radius: 4px; background: rgb(162 121 96 / 0.1); color: rgb(162 121 96 / 0.9); font-size: 12px; opacity: 1; }
.qb-card .qb-heading { color: #5c4a3d; font-size: 18px !important; line-height: 28px; text-wrap: wrap; hyphens: manual; }
.qb-card .qb-heading + p { ${clamp(2)} margin-top: 8px; font-size: 14px; line-height: 20px; color: rgb(92 74 61 / 0.7); opacity: 1; }
@media (min-width: 768px) { .qb-container { padding-inline: 32px !important; } .qb-section-header .qb-heading { font-size: 30px !important; line-height: 36px; } }
`;

/** The cover stands beside the title from the large width, and is as tall as the live pictures on a phone. */
const headerCss = `
background-image: radial-gradient(ellipse at top, rgb(162 121 96 / 0.6), transparent 60%);
padding-block: 186px 80px;
.qb-container { max-width: 1400px; padding-inline: 24px !important; }
.qb-article-header { display: flex !important; gap: 32px !important; }
.qb-article-header-text { gap: 24px; }
.qb-eyebrow { ${pill} margin: 0; }
h1 { max-width: 896px; line-height: 1.25; font-weight: 600; text-shadow: 2px 1px 1px rgb(0 0 0 / 0.3); text-wrap: wrap; font-size: 24px !important; }
.qb-small { font-size: 14px; line-height: 20px; }
.qb-article-cover { height: 400px; aspect-ratio: auto; border-radius: 16px; }
@media (min-width: 768px) { padding-block: 218px 112px; h1 { font-size: 36px !important; } .qb-article-cover { height: 240px; } }
@media (min-width: 1024px) {
  .qb-article-header { display: grid !important; grid-template-columns: minmax(0, 1fr) 542px; gap: 48px !important; }
  h1 { font-size: 48px !important; }
  .qb-article-cover { height: 256px; }
}
`;

/** The layout of every post. */
export async function article(): Promise<DocumentData> {
  const page = await pageCopy("blog/laserontharing-gentlemax-pro-plus");
  const [hero, body, related] = [page("hero"), page("article"), page("related")];
  const share: Block[] = [
    block("Text", { body: paragraph(body.text("span")), size: "-1", tone: "60", measure: "full", tune: { base: {}, lg: { hide: true } } }),
    block("Button", { label: body.button(), link: { kind: "action", value: "share" }, icon: "share-2", iconPosition: "start", size: "sm", emphasis: "soft" }),
  ];
  return toDocument(
    "lume-article",
    [
      // Lies over the post header: that block has no place for a link above the title.
      section("Section", { align: "top-left", gap: "none", section: { ...bare, anchorId: "back" }, tune: { base: { mb: -138 }, md: { mb: -170 } }, css: "z-index: 2; padding-top: 96px; @media (min-width: 768px) { padding-top: 128px; } .qb-container { max-width: 1400px; padding-inline: 24px !important; } .qb-button { min-height: 42px; padding: 8px 12px; border: 1px solid rgb(250 241 226 / 0.2); border-radius: 12px; background: none; box-shadow: none; color: rgb(250 241 226 / 0.8); font: 400 16px/24px var(--qb-font-body); }" }, [
        block("Button", { label: hero.text("span"), link: pageLink("blog"), emphasis: "outline", icon: "arrow-left", iconPosition: "start", size: "md" }),
      ]),
      section("ArticleHeader", { layout: "split", titleSize: "6", coverAspect: "4/3", showExcerpt: false, section: { ...onCanvas, anchorId: "hero" }, css: headerCss }),
      section("ArticleBody", { measure: "full", section: { ...card, spacingTop: "xl", spacingBottom: "md", anchorId: "article", background: { surface: "waves-subtle-top" } }, tune: { base: { mt: -24, mb: 0 } }, css: bodyCss }),
      section("Section", { align: "top-left", gap: "none", section: { ...card, join: "previous", spacingTop: "md", spacingBottom: { base: "xl", md: "2xl" }, anchorId: "share" }, css: shareCss }, [
        block("Stack", { direction: "row", align: "center", gap: "sm", tune: { base: { width: { v: 100, u: "%" } } } }, share),
      ]),
      section("RelatedPosts", {
        header: { title: related.text("h2"), intro: "", eyebrow: "", align: "center" },
        limit: 2,
        columns: { base: 1, md: 2, lg: 2 },
        showCover: false,
        showCategory: true,
        showDate: false,
        section: { ...bare, spacingTop: { base: "2xl", md: "3xl" }, spacingBottom: "xl", anchorId: "related" },
        css: relatedCss,
      }),
      section("Section", { align: "top", gap: "none", section: { ...onCanvas, spacingTop: "none", spacingBottom: { base: "2xl", md: "3xl" }, anchorId: "cta" }, css: `background-image: radial-gradient(closest-side, rgb(162 121 96 / 0.4), transparent); ${shineCss} .qb-container { max-width: 1000px; }` }, [
        block("Heading", { text: related.text("h2", 1), level: "h2", size: { base: "3", md: "5" }, weight: "500", shadow: "soft", align: "center", wrap: "wrap", tune: { base: { mt: 1.6, mb: 17.6 }, md: { mt: -1.6, mb: 14.4 } } }),
        block("Text", { body: paragraph(related.text("p", 2)), tone: "80", align: "center", shadow: "softer", measure: "full", tune: { base: { ml: 24, mr: 24, maxWidth: px(576), mb: 32 } } }),
        block("Stack", { direction: { base: "column", sm: "row" }, gap: "sm", align: "center" }, [
          shine(related.text("button")),
          block("Button", { label: related.text("a"), link: pageLink("faq"), emphasis: "link", size: "lg" }),
        ]),
      ]),
    ],
    { headerTone: "light" },
  );
}
