import { linkActions, type LinkAction } from "../core/fields";
import { headerBarCss, headerRailCss } from "./header-css";
import { typeCss } from "./type";
import { frameCss } from "./frame";
import { stepLeadingVar, typeSize } from "./shared";
import { responsivePropertyCss, stepRules, stepVarRegistrations } from "../core/responsive";

/** Actions the site runtime always answers; their triggers show from the first paint. The others wait for a feature to register. */
const builtInActions: readonly LinkAction[] = ["share", "copy", "scroll-top", "back"];
const waitingActions = linkActions.filter((a) => !builtInActions.includes(a));

const typeStep = (step: string | number) => `font-size: ${typeSize(step)}; --qb-type-leading: ${stepLeadingVar(step)};`;
/** Text at a type step that carries no font role class, which would read the step's line height itself. */
const steppedText = [
  ".qb-prose", ".qb-announcement", ".qb-small", ".qb-intro", ".qb-eyebrow", ".qb-quote-text", ".qb-figure figcaption", ".qb-figure-overlay", ".qb-article-body figcaption",
  ".qb-annotation-legend", ".qb-specs dt", ".qb-specs dd", ".qb-specs-note", ".qb-review-sources", ".qb-logo-item > span", ".qb-field label", ".qb-site-footer-title",
  ".qb-pagination-range", ".qb-crumbs ol", ".qb-cart-subtotal", ".qb-cart-error", ".qb-account-error", ".qb-consent-placeholder p:first-child",
];

/**
 * Static CSS for the block library. Theme-independent: consumes `--qb-*`
 * variables from compileTheme. Blocks ship their own CSS (instead of relying
 * on the host's Tailwind) so they render identically in the Studio iframe,
 * any storefront and future client sites without `@source` scanning.
 * Responsive values travel as CSS variables set inline (`--qb-cols-md`...);
 * `core/responsive.ts` writes both the variables and the rules reading them.
 */
export const blockCss = /* css */ `
.qb-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
:where(${steppedText.join(", ")}) { line-height: var(--qb-type-leading, inherit); }
.qb-small { ${typeStep("-1")} }
.qb-intro { ${typeStep("1")} max-width: 60ch; margin: 0; text-wrap: pretty; }
.qb-empty {
  display: grid; place-items: center; padding: 1rem; text-align: center;
  font: 500 13px/1.3 ui-sans-serif, system-ui, sans-serif; color: var(--qb-text-muted);
  border: 1.5px dashed color-mix(in oklab, var(--qb-text) 25%, transparent);
  border-radius: var(--qb-radius-md);
  background: color-mix(in oklab, var(--qb-text) 4%, transparent);
}
.qb-media-placeholder { display: block; aspect-ratio: var(--qb-media-aspect, 1/1); border-radius: var(--qb-radius-md); background: color-mix(in oklab, var(--qb-text) 8%, transparent); }
/* Section kits bring their own element rules; :not(:where()) keeps these resets out without adding specificity. */
[data-theme] img:not(:where([data-kit] *)), [data-theme] video:not(:where([data-kit] *)) { max-width: 100%; display: block; }
[data-theme] :where(h1, h2, h3, h4, p, figure, blockquote, ul, ol):not(:where([data-kit] *)) { margin: 0; }
/* Long compound words (Dutch, German) in large headings break instead of widening the page.
   Words under 12 letters wrap whole: "réfrigé-rées" reads worse than one more line. */
[data-theme] :where(h1, h2, h3, h4):not(:where([data-kit] *)) { overflow-wrap: break-word; hyphens: auto; hyphenate-limit-chars: 12 5 5; }

/* ---- layout ------------------------------------------------------------ */
${stepVarRegistrations("dir", "cols", "box-p", "spacer")}
.qb-stack { display: flex; min-width: 0; }
.qb-grid { display: grid; list-style: none; padding: 0; }
${stepRules("dir", { base: "column" }, (dir) => `.qb-stack { flex-direction: ${dir}; }`)}
${stepRules("cols", { base: 1 }, (cols) => `.qb-grid { grid-template-columns: repeat(${cols}, minmax(0, 1fr)); }`)}
.qb-columns { display: grid; grid-template-columns: minmax(0, 1fr); }
.qb-column { display: flex; flex-direction: column; gap: var(--qb-gap-sm); min-width: 0; }
@media (max-width: 767px) { .qb-columns[data-reverse-mobile] > :first-child { order: 2; } }
@media (min-width: 768px) { .qb-columns { grid-template-columns: var(--qb-col-a) var(--qb-col-b); } }
.qb-box { background: var(--qb-background); color: var(--qb-text); }
.qb-box[data-border] { border: var(--qb-border-width) solid var(--qb-border); }
${stepRules("box-p", {}, (p) => `.qb-box { padding: ${p}; }`)}
${stepRules("spacer", {}, (h) => `.qb-spacer { height: ${h}; }`)}
.qb-divider { border: 0; border-top: var(--qb-border-width, 1px) solid var(--qb-border); width: 100%; }
.qb-divider[data-style="dashed"] { border-top-style: dashed; }
.qb-divider[data-style="dotted"] { border-top-style: dotted; border-top-width: 2px; }
.qb-divider[data-style="accent"] { width: 4rem; border-top: 3px solid var(--qb-accent-text); border-radius: 2px; }
.qb-divider[data-style="wave"] {
  border: 0; height: 12px; background: var(--qb-border);
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='12'%3E%3Cpath d='M0 6 Q6 0 12 6 T24 6' fill='none' stroke='black' stroke-width='2'/%3E%3C/svg%3E") repeat-x center / 24px 12px;
          mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='12'%3E%3Cpath d='M0 6 Q6 0 12 6 T24 6' fill='none' stroke='black' stroke-width='2'/%3E%3C/svg%3E") repeat-x center / 24px 12px;
}
.qb-rail {
  display: grid; grid-auto-flow: column; list-style: none; padding: 0 0 var(--qb-gap-xs);
  overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: thin;
}
.qb-rail > * { scroll-snap-align: start; }
/* Below md the next card peeks in, a hint that the row scrolls. */
${stepRules("cols", { base: 1, md: 2, lg: 3 }, (cols, bp) => `.qb-rail { grid-auto-columns: calc((100% - (${cols} - 1) * var(--qb-gap-md)) / ${cols}${bp === "base" || bp === "sm" ? " * 0.9" : ""}); }`)}

/* ---- elements ---------------------------------------------------------- */
.qb-eyebrow { color: var(--qb-accent-text); ${typeStep("-1")} letter-spacing: 0.08em; text-transform: uppercase; }
.qb-eyebrow > span { display: inline-flex; align-items: center; gap: 0.4em; }
.qb-eyebrow[data-look="pill"] > span {
  padding: 0.35em 0.9em; border-radius: var(--qb-radius-full);
  background: color-mix(in oklab, var(--qb-accent-text) 12%, transparent);
}
.qb-button[data-size="sm"] { font-size: var(--qb-step-n1); padding: calc(var(--qb-btn-py) * 0.7) calc(var(--qb-btn-px) * 0.75); }
.qb-button[data-size="lg"] { font-size: var(--qb-step-1); padding: calc(var(--qb-btn-py) * 1.25) calc(var(--qb-btn-px) * 1.25); }
.qb-button:is([data-size="sm"], [data-size="lg"]) { min-height: auto; }
.qb-button[data-size="xl"] { min-height: 48px; padding-block: 0.5em; }
.qb-button[data-size="2xl"] { min-height: 56px; padding-block: 0.5em; padding-inline: calc(var(--qb-btn-px) * 1.25); font-size: var(--qb-step-1); }
/* A square around the icon, as high as the same button with a label. */
.qb-button[data-icon-only] { position: relative; aspect-ratio: 1; padding-inline: 0; min-width: calc(1lh + 2 * var(--qb-btn-py)); }
.qb-button[data-icon-only][data-size="xl"] { min-width: 48px; }
.qb-button[data-icon-only][data-size="2xl"] { min-width: 56px; }
.qb-button-group { display: flex; flex-wrap: wrap; align-items: center; }
@media (max-width: 767px) { .qb-stack-mobile { flex-direction: column; align-items: stretch; } .qb-stack-mobile .qb-button { width: 100%; } }
.qb-figure { display: flex; flex-direction: column; gap: var(--qb-gap-2xs); }
.qb-figure figcaption { ${typeStep("-1")} }
.qb-image, .qb-video { display: block; width: 100%; height: auto; }
.qb-video, .qb-embed { width: 100%; border: 0; object-fit: cover; }
${frameCss}
.qb-media-frame { position: relative; overflow: hidden; isolation: isolate; }
.qb-image[data-blend="multiply"] { mix-blend-mode: multiply; }
.qb-media-frame:has(> .qb-image[data-blend], > .qb-media-link > .qb-image[data-blend]) { isolation: auto; background-color: var(--qb-blend-plate, transparent); }
.qb-media-frame[data-ratio] :is(.qb-image, .qb-video) { height: 100%; }
.qb-media-frame[data-ratio] > .qb-media-link { display: block; height: 100%; }
.qb-media-frame :is(.qb-image, .qb-video) { scale: calc(var(--qb-px-scale, 1) * var(--qb-hover-scale, 1)); transition: scale var(--qb-duration-slow) var(--qb-ease), filter var(--qb-duration-slow) var(--qb-ease); }
.qb-media-frame[data-mask="circle"] { border-radius: 50%; }
.qb-media-frame[data-mask="arch"] { border-radius: 9999px 9999px var(--qb-frame-radius, 0) var(--qb-frame-radius, 0); }
.qb-media-frame[data-mask="squircle"] { border-radius: 22%; }
@supports (corner-shape: squircle) { .qb-media-frame[data-mask="squircle"] { border-radius: 32%; corner-shape: squircle; } }
.qb-media-frame[data-mask="slant"] { border-radius: 0; clip-path: polygon(0 0, 100% 0, 100% 86%, 0 100%); }
.qb-media-frame:is([data-mask="blob"], [data-mask="custom"]) { border-radius: 0; mask-repeat: no-repeat; mask-position: center; }
.qb-media-frame[data-mask="blob"] { mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200' preserveAspectRatio='none'%3E%3Cpath d='M104 8C150 2 196 30 192 82C189 118 200 150 178 176C154 204 104 196 70 190C34 184 4 160 8 118C11 86 0 58 22 34C42 12 72 12 104 8Z'/%3E%3C/svg%3E"); mask-size: 100% 100%; }
.qb-media-frame[data-mask="custom"] { mask-image: var(--qb-mask-image); mask-size: contain; }
.qb-figure-overlay { position: absolute; inset: auto 0 0; z-index: 1; padding: var(--qb-gap-lg) var(--qb-gap-sm) var(--qb-gap-sm); ${typeStep("-1")} color: #fff; background: linear-gradient(transparent, rgb(0 0 0 / 0.62)); pointer-events: none; }
.qb-figure-overlay[data-style="plate"] { inset: auto auto var(--qb-gap-sm) var(--qb-gap-sm); max-width: calc(100% - 2 * var(--qb-gap-sm)); padding: 0.5em 0.8em; background: var(--qb-primary); color: var(--qb-on-primary); font-family: var(--qb-font-mono); font-size: var(--qb-step-n2); letter-spacing: 0.04em; line-height: 1.4; }
.qb-figure[data-annotated] { container-type: inline-size; width: 100%; }
.qb-annotations { position: absolute; inset: 0; z-index: 1; margin: 0; padding: 0; list-style: none; pointer-events: none; }
.qb-annotations > li { position: absolute; left: var(--qb-pin-x); top: var(--qb-pin-y); display: flex; align-items: center; translate: -0.75em -50%; }
.qb-annotations > li[data-side="left"] { flex-direction: row-reverse; translate: calc(-100% + 0.75em) -50%; }
.qb-annotation-pin { display: inline-grid; place-items: center; flex: none; width: 1.5em; height: 1.5em; border-radius: 999px; background: var(--qb-primary); color: var(--qb-on-primary); font: 600 var(--qb-step-n2)/1 var(--qb-font-mono); box-shadow: 0 0 0 4px color-mix(in oklab, var(--qb-primary) 16%, transparent); }
.qb-annotation-label { position: relative; margin-inline: 1.75em; padding: 0.4em 0.65em; white-space: nowrap; background: var(--qb-surface); color: var(--qb-on-surface); border: var(--qb-border-width) solid var(--qb-border); font-family: var(--qb-font-mono); font-size: var(--qb-step-n2); letter-spacing: 0.04em; }
.qb-annotation-label::before { content: ""; position: absolute; top: 50%; right: 100%; width: 1.75em; height: 1px; background: var(--qb-primary); }
.qb-annotations > li[data-side="left"] .qb-annotation-label::before { right: auto; left: 100%; }
.qb-annotation-legend { display: none; gap: var(--qb-gap-2xs); margin: var(--qb-gap-xs) 0 0; padding: 0; list-style: none; ${typeStep("-1")} color: var(--qb-text-muted); }
.qb-annotation-legend > li { display: flex; align-items: center; gap: 0.6em; }
.qb-annotation-legend .qb-annotation-pin { box-shadow: none; }
@container (max-width: 560px) { .qb-annotation-label { display: none; } .qb-annotation-legend { display: grid; } }
.qb-specs { display: grid; gap: var(--qb-gap-xs); }
.qb-specs-title { margin: 0; ${typeStep("-2")} color: var(--qb-accent-text); }
.qb-specs dl { display: grid; margin: 0; border-top: var(--qb-border-width) solid var(--qb-border); }
.qb-specs dl > div { display: grid; grid-template-columns: minmax(8em, 2fr) 3fr; gap: var(--qb-gap-sm); align-items: baseline; padding: 0.8em 0; border-bottom: var(--qb-border-width) solid var(--qb-border); }
.qb-specs dt { color: var(--qb-text-muted); ${typeStep("-1")} }
.qb-specs dd { margin: 0; color: var(--qb-heading); font-weight: 600; font-variant-numeric: tabular-nums; }
.qb-specs[data-values="mono"] dd { font-family: var(--qb-font-mono); font-weight: 500; ${typeStep("-1")} }
@media (min-width: 900px) { .qb-specs[data-columns="2"] dl { grid-template-columns: 1fr 1fr; column-gap: var(--qb-gap-lg); } }
.qb-specs-note { margin: 0; ${typeStep("-2")} color: var(--qb-text-muted); }
.qb-media-frame::after { content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none; opacity: 0; }
@media (hover: hover) {
  .qb-figure[data-hover="zoom"]:is(:hover, :focus-within) .qb-media-frame { --qb-hover-scale: 1.06; }
  .qb-figure[data-hover="color"] :is(.qb-image, .qb-video) { filter: grayscale(1); }
  .qb-figure[data-hover="color"]:is(:hover, :focus-within) :is(.qb-image, .qb-video) { filter: none; }
  .qb-figure[data-hover="lift"] .qb-media-frame { transition: translate var(--qb-duration-base) var(--qb-ease), box-shadow var(--qb-duration-base) var(--qb-ease); }
  .qb-figure[data-hover="lift"]:is(:hover, :focus-within) .qb-media-frame { translate: 0 -4px; box-shadow: 0 14px 30px -18px rgb(0 0 0 / 0.45); }
  .qb-figure[data-hover="shine"] .qb-media-frame::after { opacity: 1; background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / 0.38) 50%, transparent 65%); translate: -110% 0; }
  .qb-figure[data-hover="shine"]:is(:hover, :focus-within) .qb-media-frame::after { translate: 110% 0; transition: translate 0.9s var(--qb-ease); }
}
.qb-media-link:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: -4px; }
@keyframes qb-parallax { from { translate: 0 calc(var(--qb-px-shift) * -1); } to { translate: 0 var(--qb-px-shift); } }
@keyframes qb-reveal-fade { from { opacity: 0; } }
@keyframes qb-reveal-rise { from { opacity: 0; translate: 0 2.5rem; } }
@keyframes qb-reveal-wipe { from { clip-path: inset(100% 0 0 0); } to { clip-path: inset(0); } }
@keyframes qb-reveal-grow { from { opacity: 0; scale: 0.9; } }
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .qb-media-frame[data-parallax] { view-timeline: --qb-frame block; }
    .qb-media-frame[data-parallax] :is(.qb-image, .qb-video) { --qb-px-scale: 1.16; --qb-px-shift: 6%; animation: qb-parallax linear both; animation-timeline: --qb-frame; }
    .qb-media-frame[data-parallax="strong"] :is(.qb-image, .qb-video) { --qb-px-scale: 1.32; --qb-px-shift: 12%; }
    .qb-figure[data-reveal] { animation: linear both; animation-timeline: view(); animation-range: entry 0% cover 28%; }
    .qb-figure[data-reveal="fade"] { animation-name: qb-reveal-fade; }
    .qb-figure[data-reveal="rise"] { animation-name: qb-reveal-rise; }
    .qb-figure[data-reveal="wipe"] { animation-name: qb-reveal-wipe; }
    .qb-figure[data-reveal="grow"] { animation-name: qb-reveal-grow; }
  }
}
@media (prefers-reduced-motion: reduce) {
  .qb-media-frame { --qb-hover-scale: 1 !important; translate: none !important; }
  .qb-media-frame::after { display: none; }
}
.qb-icon { display: inline-grid; place-items: center; width: fit-content; line-height: 1; flex: none; }
.qb-icon[data-size="sm"] { font-size: var(--qb-step-0); }
.qb-icon[data-size="md"] { font-size: var(--qb-step-2); }
.qb-icon[data-size="lg"] { font-size: var(--qb-step-4); }
.qb-icon[data-size="xl"] { font-size: var(--qb-step-6); }
.qb-icon[data-tone="primary"] { color: var(--qb-primary); }
.qb-icon[data-tone="accent"] { color: var(--qb-accent-text); }
.qb-icon[data-tone="muted"] { color: var(--qb-text-muted); }
.qb-icon[data-framed] { width: 2.2em; height: 2.2em; font-size: calc(var(--qb-step-2) * 0.8); border-radius: var(--qb-radius-lg); background: color-mix(in oklab, currentColor 12%, transparent); }
.qb-badge {
  display: inline-flex; align-items: center; width: fit-content; gap: 0.3em;
  padding: 0.2em 0.65em; border-radius: var(--qb-radius-full); font-size: var(--qb-step-n2); line-height: 1.4;
  background: var(--qb-accent); color: var(--qb-on-accent);
}
.qb-badge[data-tone="primary"] { background: var(--qb-primary); color: var(--qb-on-primary); }
.qb-badge[data-tone="neutral"] { background: var(--qb-surface); color: var(--qb-on-surface); }
.qb-badge[data-tone="outline"] { background: transparent; color: var(--qb-text); border: 1px solid currentColor; }
.qb-stat-value { font-size: var(--qb-step-5); line-height: 1; color: var(--qb-heading); }
.qb-stats[data-dividers] > * + * { border-inline-start: var(--qb-border-width, 1px) solid var(--qb-border); }
@media (max-width: 767px) { .qb-stats[data-dividers] > * + * { border-inline-start: 0; } }
.qb-price { display: inline-flex; align-items: baseline; flex-wrap: wrap; gap: 0.4em; }
.qb-price strong { color: var(--qb-heading); }
.qb-price[data-size="sm"] strong { font-size: var(--qb-step-0); }
.qb-price[data-size="md"] strong { font-size: var(--qb-step-2); }
.qb-price[data-size="lg"] strong { font-size: var(--qb-step-4); }
.qb-list { display: flex; flex-direction: column; list-style: none; padding: 0; }
.qb-list li { display: flex; gap: 0.6em; align-items: flex-start; }
.qb-list-icon { color: var(--qb-primary); flex: none; margin-top: 0.2em; }
.qb-list[data-marker="bullet"] { list-style: disc; padding-left: 1.25em; }
.qb-list[data-marker="number"] { list-style: decimal; padding-left: 1.5em; }
.qb-list[data-marker="bullet"] li, .qb-list[data-marker="number"] li { display: list-item; }
.qb-logo { display: inline-flex; align-items: center; color: var(--qb-heading); text-decoration: none; font-size: var(--qb-step-2); }
.qb-logo img { height: var(--qb-logo-h, 2.5rem); width: auto; }
.qb-logo[data-size="sm"] { --qb-logo-h: 1.75rem; }
.qb-logo[data-size="lg"] { --qb-logo-h: 3.5rem; }
.qb-logo[data-size="xl"] { --qb-logo-h: 5rem; }
@keyframes qb-ambient-pulse { 50% { opacity: 0.5; } }
@keyframes qb-ambient-float { 50% { translate: 0 -0.6rem; } }
@media (prefers-reduced-motion: no-preference) {
  :is(.qb-figure[data-ambient] > .qb-media-frame, .qb-logo[data-ambient] > *) { animation: qb-ambient-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
  :is(.qb-figure[data-ambient="float"] > .qb-media-frame, .qb-logo[data-ambient="float"] > *) { animation: qb-ambient-float 6s ease-in-out infinite; }
}
.qb-avatar-block { display: inline-flex; align-items: center; gap: 0.75em; }
.qb-avatar {
  width: var(--qb-avatar, 3rem); height: var(--qb-avatar, 3rem); border-radius: 9999px; object-fit: cover; flex: none;
  display: inline-grid; place-items: center; background: var(--qb-surface); color: var(--qb-on-surface); font-weight: 600;
}
.qb-avatar-block[data-size="sm"] { --qb-avatar: 2.25rem; }
.qb-avatar-block[data-size="lg"] { --qb-avatar: 4.5rem; }
.qb-quote { display: flex; flex-direction: column; gap: var(--qb-gap-sm); }
.qb-quote-text { ${typeStep("1")} font-family: var(--qb-font-heading); color: var(--qb-heading); text-wrap: pretty; }
.qb-quote[data-size="lg"] .qb-quote-text { ${typeStep("3")} }
.qb-quote-author { display: flex; align-items: center; gap: 0.75em; }
.qb-quote-author .qb-avatar { --qb-avatar: 2.75rem; }
.qb-rating { display: flex; gap: 0.15em; color: var(--qb-accent-text); }
.qb-card { position: relative; display: flex; flex-direction: column; overflow: hidden; border-radius: var(--qb-radius-lg); height: 100%; }
.qb-card[data-look="surface"] { background: var(--qb-surface); color: var(--qb-on-surface); }
.qb-card[data-look="outline"] { border: var(--qb-border-width, 1px) solid var(--qb-border); }
.qb-card[data-look="plain"] { border-radius: 0; overflow: visible; }
/* corner: the brand's corner triangle in the top-right of the card. A square as
   wide as the card holds it, so both legs equal the card's width and the diagonal
   runs at 45 degrees whatever the card's height; the card clips the overflow. */
.qb-card[data-look="corner"] {
  --qb-card-tint: color-mix(in oklch, var(--qb-accent) 9%, transparent);
  --qb-card-tint: oklch(from var(--qb-accent) 0.6 max(c, 0.11) h / 0.11);
  border: var(--qb-border-width, 1px) solid var(--qb-border); border-radius: 2px; isolation: isolate;
}
.qb-card[data-look="corner"]::before {
  content: ""; position: absolute; top: 0; right: 0; width: 100%; aspect-ratio: 1; z-index: -1; pointer-events: none;
  background: linear-gradient(to top right, transparent calc(50% - 1px), var(--qb-border) calc(50% - 0.4px) calc(50% + 0.4px), var(--qb-card-tint) calc(50% + 1px));
}
.qb-card[data-look="corner"] :is(.qb-card-figure, .qb-media-frame) { background: radial-gradient(closest-side in oklab, var(--qb-glow, transparent), transparent); }
.qb-card-figure { overflow: hidden; }
.qb-card[data-look="plain"] .qb-card-figure { border-radius: var(--qb-radius-lg); }
.qb-card-media { display: block; width: 100%; object-fit: cover; aspect-ratio: var(--qb-media-aspect, auto); transition: scale var(--qb-duration-slow) var(--qb-ease); }
.qb-card-body { display: flex; flex-direction: column; gap: var(--qb-gap-2xs); flex: 1; }
.qb-card-link { position: absolute; inset: 0; z-index: 1; }
.qb-card[data-linked] { transition: transform var(--qb-duration-base) var(--qb-ease), box-shadow var(--qb-duration-base) var(--qb-ease); }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .qb-card[data-linked][data-hover="lift"]:is(:hover, :focus-within) { transform: translateY(-3px); }
  .qb-card[data-linked][data-hover="zoom"]:is(:hover, :focus-within) .qb-card-media { scale: 1.05; }
}
.qb-card[data-linked][data-hover="border"]:is(:hover, :focus-within) { box-shadow: inset 0 0 0 2px var(--qb-primary); }
.qb-image[data-zoom] { cursor: zoom-in; }
.qb-image[data-zoom]:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
.qb-zoom {
  position: fixed; inset: 0; padding: 0; margin: 0; border: 0; background: none;
  width: 100%; height: 100%; max-width: none; max-height: none; place-items: center; cursor: zoom-out;
}
.qb-zoom[open] { display: grid; }
.qb-zoom::backdrop { background: rgb(2 6 23 / 0.78); }
.qb-zoom-image {
  --qb-zoom-pad: clamp(0.75rem, 3vw, 1.5rem);
  box-sizing: content-box; padding: var(--qb-zoom-pad); border-radius: 2px;
  width: min(calc(88vw - 2 * var(--qb-zoom-pad)), calc((80dvh - 2 * var(--qb-zoom-pad)) * var(--qb-ratio, 1)), 44rem);
  height: auto; aspect-ratio: var(--qb-ratio, auto); object-fit: contain;
  background:
    radial-gradient(closest-side in oklab, var(--qb-glow, transparent), transparent) content-box,
    color-mix(in oklab, var(--qb-background, #fff) 50%, transparent);
  border: 1px solid color-mix(in oklab, var(--qb-border, #fff) 50%, transparent);
}
html:has(.qb-zoom[open]) { overflow: hidden; }
::view-transition-group(qb-zoom) { animation-duration: var(--qb-duration-slow, 420ms); animation-timing-function: var(--qb-ease, ease); }
::view-transition-old(qb-zoom), ::view-transition-new(qb-zoom) { height: 100%; object-fit: contain; }
.qb-card-link:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; border-radius: inherit; }

/* ---- video player ------------------------------------------------------- */
.qb-video-overlay { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; gap: var(--qb-gap-xs); padding: var(--qb-gap-md); }
.qb-video-overlay:not([data-puck-dropzone]) { pointer-events: none; }
.qb-video-overlay > * { max-width: 100%; pointer-events: auto; }
.qb-video-ui { position: absolute; inset: 0; z-index: 2; }
.qb-video-ui:has(~ .qb-video-overlay[data-puck-dropzone]) { pointer-events: none; }
.qb-video-toggle { position: absolute; inset: 0; z-index: 2; display: grid; place-items: center; width: 100%; margin: 0; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; }
.qb-video-glyph { display: grid; place-items: center; width: 4rem; height: 4rem; border-radius: 999px; background: rgb(0 0 0 / 0.45); color: #fff; transition: opacity var(--qb-duration-base) var(--qb-ease), background-color var(--qb-duration-fast) var(--qb-ease); }
.qb-video-glyph > svg { grid-area: 1 / 1; width: 40%; height: 40%; }
.qb-video-toggle > .qb-video-glyph > svg { fill: currentColor; }
.qb-video-mute.qb-video-glyph { position: absolute; z-index: 2; inset-block-end: var(--qb-gap-sm); inset-inline-end: var(--qb-gap-sm); width: 2.75rem; height: 2.75rem; margin: 0; padding: 0; border: 0; cursor: pointer; }
.qb-video-ui[data-mute-side="start"] .qb-video-mute { inset-inline: var(--qb-gap-sm) auto; }
.qb-video-ui[data-state="playing"] .qb-video-toggle > .qb-video-glyph { opacity: 0; }
.qb-video-ui[data-state="playing"] .qb-video-toggle svg:first-child, .qb-video-ui[data-state="paused"] .qb-video-toggle svg:last-child { display: none; }
.qb-video-ui[data-muted="true"] .qb-video-mute svg:first-child, .qb-video-ui[data-muted="false"] .qb-video-mute svg:last-child { display: none; }
.qb-video-toggle:focus-visible { outline: none; }
.qb-video-ui .qb-video-toggle:focus-visible > .qb-video-glyph { opacity: 1; outline: 2px solid #fff; outline-offset: 3px; }
.qb-video-mute:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
@media (hover: hover) {
  .qb-video-ui .qb-video-toggle:hover > .qb-video-glyph { opacity: 1; }
  .qb-video-toggle:hover > .qb-video-glyph, .qb-video-mute:hover { background: rgb(0 0 0 / 0.65); }
}
.qb-video-progress { position: absolute; inset: auto 0 0; height: 3px; background: rgb(255 255 255 / 0.3); pointer-events: none; }
.qb-video-progress::after { content: ""; position: absolute; inset: 0; background: #fff; transform-origin: 0 50%; scale: var(--qb-video-progress, 0) 1; transition: scale 0.25s linear; }
.qb-video-loader { display: none; position: absolute; inset: 0; z-index: 1; place-items: center; pointer-events: none; color: var(--qb-text-muted); transition: opacity var(--qb-duration-base) var(--qb-ease), visibility var(--qb-duration-base); }
.qb-video-loader::before { content: ""; position: absolute; inset: 0; background: color-mix(in oklab, var(--qb-text) 14%, var(--qb-surface)); }
.qb-video[poster] ~ .qb-video-loader::before { opacity: 0.55; }
.qb-video-loader > * { position: relative; width: clamp(3rem, 18%, 8rem); height: auto; }
.qb-video[data-ready] ~ .qb-video-loader { opacity: 0; visibility: hidden; }
@media (scripting: enabled) { .qb-video-loader { display: grid; } }
@media (scripting: none) { .qb-video-ui { display: none; } }
@keyframes qb-video-pulse { 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: no-preference) {
  .qb-video-loader[data-look="pulse"]::before, .qb-video-loader > * { animation: qb-video-pulse calc(var(--qb-duration-slow) * 3) ease-in-out infinite; }
  .qb-video[data-ready] ~ .qb-video-loader::before, .qb-video[data-ready] ~ .qb-video-loader > * { animation: none; }
}

/* ---- section building blocks -------------------------------------------- */
.qb-section-header { display: flex; flex-direction: column; gap: var(--qb-gap-xs); margin-bottom: var(--qb-gap-lg); max-width: 48rem; }
.qb-section-header[data-align="center"] { text-align: center; align-items: center; margin-inline: auto; }
.qb-section-header .qb-button { margin-top: var(--qb-gap-2xs); align-self: flex-start; }
.qb-section-header[data-align="center"] .qb-button { align-self: center; }

.qb-hero { position: relative; display: grid; gap: var(--qb-gap-xl); align-items: center; }
.qb-hero-content { position: relative; z-index: 1; max-width: 44rem; }
.qb-hero-figure { position: relative; }
.qb-hero-media { width: 100%; aspect-ratio: var(--qb-media-aspect, auto); object-fit: cover; border-radius: var(--qb-media-radius); }
@media (min-width: 1024px) {
  .qb-hero[data-layout="split"] { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
  .qb-hero[data-layout="split"][data-media-position="start"] .qb-hero-figure { order: -1; }
}
.qb-hero[data-layout="typographic"] { justify-items: center; }
.qb-hero[data-layout="typographic"] .qb-hero-content { max-width: 56rem; }
.qb-hero[data-layout="stacked"] .qb-hero-content { margin-inline: auto; text-align: center; align-items: center; }
.qb-hero[data-layout="overlay"] { display: flex; flex-direction: column; padding: var(--qb-gap-lg); color: #fff; }
.qb-hero[data-layout="overlay"] .qb-heading, .qb-hero[data-layout="overlay"] .qb-muted, .qb-hero[data-layout="overlay"] .qb-eyebrow { color: inherit; }
.qb-hero-backdrop { position: absolute; inset: 0; overflow: hidden; border-radius: var(--qb-media-radius); }
.qb-section[data-width="full"] .qb-hero-backdrop { border-radius: 0; }
.qb-r-backdrop .qb-hero-backdrop { border-radius: var(--qb-backdrop-radius); }
.qb-hero-backdrop .qb-hero-media { height: 100%; aspect-ratio: auto; border-radius: 0; }
.qb-hero-backdrop::after { content: ""; position: absolute; inset: 0; background: #000; opacity: var(--qb-overlay, 0.4); }

/* ---- steel reveal hero -------------------------------------------------- */
.qb-reveal { position: relative; --qb-reveal-h: 80vh; --qb-reveal-pad: clamp(6px, 0.8vw, 12px); --qb-reveal-open: 1;
  --qb-reveal-steel: linear-gradient(100deg, rgba(255,255,255,0.5) 0%, rgba(0,0,0,0.08) 22%, rgba(255,255,255,0.36) 40%, rgba(0,0,0,0.13) 62%, rgba(255,255,255,0.46) 82%, rgba(0,0,0,0.1) 100%), repeating-linear-gradient(180deg, rgba(255,255,255,0.14) 0 1px, rgba(0,0,0,0.03) 1px 3px), var(--qb-background-alt);
  --qb-reveal-frame: linear-gradient(180deg, rgba(255,255,255,0.4), rgba(0,0,0,0.3) 50%, rgba(255,255,255,0.15)), var(--qb-background-alt); }
.qb-reveal-stage { position: relative; display: grid; place-items: center; align-content: center; gap: var(--qb-gap-md); min-height: calc(var(--qb-reveal-h) + var(--qb-gap-2xl)); padding: var(--qb-gap-lg) var(--qb-gap-sm); }
.qb-reveal-cabinet { position: relative; width: min(100%, 72rem); height: var(--qb-reveal-h); perspective: 1800px; border-radius: var(--qb-radius-sm); background: var(--qb-reveal-frame); box-shadow: 0 0 0 1px rgba(0,0,0,0.3), 0 40px 70px -40px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.6), inset 0 -1px 0 rgba(0,0,0,0.25); }
.qb-reveal-interior { position: absolute; inset: var(--qb-reveal-pad); overflow: hidden; display: grid; place-items: center; padding: clamp(var(--qb-gap-md), 4vw, var(--qb-gap-xl)); border-radius: max(0px, calc(var(--qb-radius-sm) - 2px)); box-shadow: inset 0 0 90px rgba(0,0,0,0.5); }
.qb-reveal-interior::before { content: ""; position: absolute; inset: 0; background: radial-gradient(ellipse 70% 80% at 50% 55%, rgba(0,0,0,0.72), rgba(0,0,0,0.3) 100%); pointer-events: none; }
.qb-reveal-media { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.85; }
.qb-reveal-shelves { position: absolute; inset: 0; background:
  linear-gradient(180deg, rgba(255,255,255,0) 24.6%, rgba(255,255,255,0.75) 24.8%, rgba(255,255,255,0.75) 25.2%, rgba(255,255,255,0) 25.4%),
  linear-gradient(180deg, rgba(255,255,255,0) 49.6%, rgba(255,255,255,0.75) 49.8%, rgba(255,255,255,0.75) 50.2%, rgba(255,255,255,0) 50.4%),
  linear-gradient(180deg, rgba(255,255,255,0) 74.6%, rgba(255,255,255,0.75) 74.8%, rgba(255,255,255,0.75) 75.2%, rgba(255,255,255,0) 75.4%),
  linear-gradient(180deg, color-mix(in oklab, var(--qb-background) 80%, black), var(--qb-background)); }
.qb-reveal-content { position: relative; z-index: 1; max-width: 48rem; }
.qb-reveal-content .qb-heading, .qb-reveal-content .qb-muted, .qb-reveal-content .qb-eyebrow { color: inherit; }
.qb-reveal-door { position: absolute; top: var(--qb-reveal-pad); bottom: var(--qb-reveal-pad); width: calc(50% - var(--qb-reveal-pad)); background: var(--qb-reveal-steel); backface-visibility: hidden; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.55), inset 0 0 0 2px rgba(0,0,0,0.05), 0 0 0 1px rgba(0,0,0,0.1), 0 10px 30px -10px rgba(0,0,0,0.5); }
.qb-reveal-door::before { content: ""; position: absolute; inset: 7% 9%; border: 1px solid rgba(0,0,0,0.08); border-radius: 2px; box-shadow: inset 0 1px 0 rgba(255,255,255,0.55); }
.qb-reveal-door[data-side="start"] { left: var(--qb-reveal-pad); transform-origin: left center; transform: rotateY(calc(-108deg * var(--qb-reveal-open))); border-radius: max(0px, calc(var(--qb-radius-sm) - 2px)) 0 0 max(0px, calc(var(--qb-radius-sm) - 2px)); }
.qb-reveal-door[data-side="end"] { right: var(--qb-reveal-pad); transform-origin: right center; transform: rotateY(calc(108deg * var(--qb-reveal-open))); border-radius: 0 max(0px, calc(var(--qb-radius-sm) - 2px)) max(0px, calc(var(--qb-radius-sm) - 2px)) 0; }
.qb-reveal-door[data-handle]::after { content: ""; position: absolute; top: 32%; bottom: 32%; width: clamp(8px, 0.9vw, 14px); border-radius: 999px; background: linear-gradient(90deg, rgba(0,0,0,0.45), rgba(255,255,255,0.85) 45%, rgba(0,0,0,0.3)), var(--qb-surface); box-shadow: 0 3px 8px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(0,0,0,0.15); }
.qb-reveal-door[data-side="start"][data-handle]::after { right: 4%; }
.qb-reveal-door[data-side="end"][data-handle]::after { left: 4%; }
.qb-reveal-hint { margin: 0; font-size: var(--qb-step-n1); letter-spacing: 0.14em; text-transform: uppercase; color: var(--qb-muted); opacity: calc(1 - var(--qb-reveal-open)); }
.qb-reveal-hint span::after { content: ""; display: block; width: 1px; height: 1.5rem; margin: 0.5rem auto 0; background: currentColor; }
@keyframes qb-reveal-door-start { from { transform: rotateY(0deg); } to { transform: rotateY(-108deg); } }
@keyframes qb-reveal-door-end { from { transform: rotateY(0deg); } to { transform: rotateY(108deg); } }
@keyframes qb-reveal-inside { from { opacity: 0; translate: 0 3rem; } to { opacity: 1; translate: 0 0; } }
@keyframes qb-reveal-zoom { from { scale: 1.1; } to { scale: 1; } }
@keyframes qb-reveal-hint-out { from { opacity: 1; } to { opacity: 0; } }
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .qb-reveal:not([data-static]) { view-timeline: --qb-reveal block; height: calc(100vh + 100vh); }
    .qb-reveal:not([data-static])[data-length="short"] { height: calc(100vh + 50vh); }
    .qb-reveal:not([data-static])[data-length="long"] { height: calc(100vh + 150vh); }
    .qb-reveal:not([data-static]) .qb-reveal-stage { position: sticky; top: var(--qb-header-h, 0px); height: calc(100vh - var(--qb-header-h, 0px)); min-height: 0; }
    .qb-reveal:not([data-static]) .qb-reveal-cabinet { max-height: calc(100vh - var(--qb-header-h, 0px) - var(--qb-gap-lg) * 2 - 4rem); }
    .qb-reveal:not([data-static]) :is(.qb-reveal-door, .qb-reveal-content, .qb-reveal-media, .qb-reveal-hint) { animation: linear both; animation-timeline: --qb-reveal; animation-range: contain 0% contain 100%; }
    .qb-reveal:not([data-static]) .qb-reveal-door[data-side="start"] { animation-name: qb-reveal-door-start; }
    .qb-reveal:not([data-static]) .qb-reveal-door[data-side="end"] { animation-name: qb-reveal-door-end; }
    .qb-reveal:not([data-static]) .qb-reveal-content { animation-name: qb-reveal-inside; animation-range: contain 30% contain 95%; }
    .qb-reveal:not([data-static]) .qb-reveal-media { animation-name: qb-reveal-zoom; }
    .qb-reveal:not([data-static]) .qb-reveal-hint { animation-name: qb-reveal-hint-out; animation-range: contain 0% contain 35%; opacity: 1; }
  }
}

.qb-split { display: grid; gap: var(--qb-gap-xl); grid-template-columns: minmax(0, 1fr); }
.qb-split-media img, .qb-split-media video { width: 100%; aspect-ratio: var(--qb-media-aspect, auto); object-fit: cover; border-radius: var(--qb-media-radius); }
@media (min-width: 768px) {
  .qb-split { grid-template-columns: var(--qb-col-a) var(--qb-col-b); }
  .qb-split[data-media-position="end"] { grid-template-columns: var(--qb-col-b) var(--qb-col-a); }
  .qb-split[data-media-position="end"] .qb-split-media { order: 2; }
  .qb-split[data-bleed] .qb-split-media img { border-radius: 0; }
}
.qb-rich-text { max-width: 44rem; margin-inline: auto; }
.qb-cta-content { display: flex; flex-direction: column; gap: var(--qb-gap-sm); align-items: center; text-align: center; }
.qb-cta[data-panel] { padding: var(--qb-gap-xl) var(--qb-gap-lg); border-radius: var(--qb-radius-xl); }
@media (min-width: 768px) {
  .qb-cta[data-layout="row"] .qb-cta-content { flex-direction: row; justify-content: space-between; text-align: start; flex-wrap: wrap; }
}
.qb-slideshow { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
.qb-slideshow::-webkit-scrollbar { display: none; }
.qb-slide {
  position: relative; flex: 0 0 100%; min-height: var(--qb-slide-h, 80vh); scroll-snap-align: start;
  display: flex; flex-direction: column; padding: var(--qb-gap-xl) var(--qb-gap-lg); color: #fff; isolation: isolate;
  background: color-mix(in oklab, var(--qb-text) 70%, transparent);
}
.qb-slide > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: -2; }
.qb-slide::after { content: ""; position: absolute; inset: 0; background: #000; opacity: var(--qb-overlay, 0.35); z-index: -1; }
.qb-slide .qb-heading, .qb-slide .qb-eyebrow { color: inherit; }
.qb-slide-content { max-width: 40rem; }

.qb-feature { display: flex; flex-direction: column; gap: var(--qb-gap-xs); height: 100%; }
.qb-feature[data-look="card"] { background: var(--qb-surface); color: var(--qb-on-surface); padding: var(--qb-gap-md); border-radius: var(--qb-radius-lg); }
.qb-feature[data-look="outline"] { border: var(--qb-border-width, 1px) solid var(--qb-border); padding: var(--qb-gap-md); border-radius: var(--qb-radius-lg); }
.qb-feature-media { width: 100%; aspect-ratio: 4/3; object-fit: cover; border-radius: var(--qb-radius-md); }
.qb-testimonial[data-look="card"] { background: var(--qb-surface); color: var(--qb-on-surface); padding: var(--qb-gap-md); border-radius: var(--qb-radius-lg); height: 100%; }
.qb-review .qb-avatar { display: grid; place-items: center; background: color-mix(in oklab, currentColor 10%, transparent); color: inherit; font-weight: 600; }
.qb-review-by { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; line-height: 1.25; }
.qb-review-source { display: inline-flex; align-items: center; gap: 0.4em; margin-inline-start: auto; flex: none; font-size: var(--qb-step-n1); }
.qb-review-text { white-space: pre-line; overflow-wrap: anywhere; text-wrap: pretty; }
.qb-review-text[data-clamp] { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--qb-lines); line-clamp: var(--qb-lines); overflow: hidden; }
.qb-review-sources { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--qb-gap-xs) var(--qb-gap-md); margin: var(--qb-gap-md) 0 0; padding: var(--qb-gap-sm) 0 0; border-top: var(--qb-border-width, 1px) solid var(--qb-border); list-style: none; ${typeStep("-1")} }
.qb-review-sources li { display: inline-flex; align-items: center; gap: 0.5em; }
.qb-review-mark { display: inline-grid; place-items: center; width: 1.5em; height: 1.5em; border-radius: 50%; background: var(--qb-primary); color: var(--qb-on-primary); font-size: 0.85em; font-weight: 700; line-height: 1; }
.qb-review-mark[data-source="salonized"] { background: #ff6b6b; color: #1a1a1a; }
.qb-reviews { min-width: 0; }
.qb-reviews[data-live] .qb-rail { scrollbar-width: none; }
.qb-reviews .qb-rail:focus-visible { outline: 2px solid var(--qb-primary); outline-offset: 4px; }
/* The buttons keep their room while they wait for the script, so nothing jumps. */
.qb-reviews-nav { display: flex; justify-content: flex-end; gap: var(--qb-gap-xs); margin-top: var(--qb-gap-sm); visibility: hidden; }
.qb-reviews[data-live] .qb-reviews-nav { visibility: visible; }
.qb-reviews[data-fits] .qb-reviews-nav { display: none; }
.qb-reviews-nav[data-dots] { justify-content: center; align-items: center; }
.qb-reviews-dots { display: flex; flex-wrap: wrap; justify-content: center; min-width: 0; }
.qb-reviews-nav button[data-step] { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border: var(--qb-border-width, 1px) solid var(--qb-border); border-radius: 9999px; background: none; color: inherit; cursor: pointer; }
/* The tap area is wider than the dot. */
.qb-reviews-dots button { display: grid; place-items: center; min-width: 1.5rem; height: 2.75rem; padding: 0 4px; border: 0; background: none; color: inherit; cursor: pointer; }
.qb-reviews-dots button[hidden] { display: none; }
.qb-reviews-dots button::before { content: ""; width: 0.5rem; height: 0.5rem; border-radius: 9999px; background: currentColor; opacity: 0.3; transition: width var(--qb-duration-fast) var(--qb-ease), opacity var(--qb-duration-fast); }
.qb-reviews-dots button[aria-current]::before { width: 1.5rem; background: var(--qb-primary); opacity: 1; }
@media (hover: hover) { .qb-reviews-dots button:hover::before { opacity: 0.7; } .qb-reviews-dots button[aria-current]:hover::before { opacity: 1; } .qb-reviews-nav button[data-step]:hover { background: var(--qb-surface); color: var(--qb-on-surface); } }
[dir="rtl"] .qb-reviews-nav svg { transform: scaleX(-1); }

.qb-faq { display: grid; gap: var(--qb-gap-lg); }
@media (min-width: 1024px) { .qb-faq[data-layout="side"] { grid-template-columns: 2fr 3fr; align-items: start; } }
.qb-faq[data-layout="side"] .qb-section-header { margin-bottom: 0; }
.qb-faq-items { display: flex; flex-direction: column; max-width: 48rem; width: 100%; margin-inline: auto; }

/* ---- accordion ---------------------------------------------------------- */
.qb-accordion { display: flex; flex-direction: column; width: 100%; min-width: 0; }
.qb-accordion-item { border-bottom: var(--qb-border-width, 1px) solid var(--qb-border); }
.qb-accordion-item summary {
  display: flex; justify-content: space-between; align-items: center; gap: 1em; cursor: pointer; list-style: none;
  padding-block: var(--qb-gap-sm); font-weight: 600; color: var(--qb-heading);
}
.qb-accordion-item summary::-webkit-details-marker { display: none; }
.qb-accordion-item summary:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
.qb-accordion-marker { flex: none; transition: transform var(--qb-duration-fast) var(--qb-ease); }
.qb-accordion-item[open] .qb-accordion-marker { transform: rotate(45deg); }
.qb-accordion-item[open] .qb-accordion-chevron { transform: rotate(180deg); }
.qb-accordion-item > :not(summary) { padding-bottom: var(--qb-gap-sm); }
.qb-accordion[data-divider="none"] > .qb-accordion-item { border: 0; }
.qb-accordion[data-divider="boxes"] { gap: var(--qb-gap-2xs); }
.qb-accordion[data-divider="boxes"] > .qb-accordion-item { border: var(--qb-border-width, 1px) solid var(--qb-border); border-radius: var(--qb-radius-md); padding-inline: var(--qb-gap-sm); }
/* The answer's box grows from nothing. Padding would keep a closed row open, so it grows along. */
@media (prefers-reduced-motion: no-preference) {
  .qb-accordion-item::details-content { display: grid; grid-template-rows: 0fr; overflow: hidden; transition: grid-template-rows var(--qb-duration-base) var(--qb-ease), content-visibility var(--qb-duration-base) allow-discrete; }
  .qb-accordion-item[open]::details-content { grid-template-rows: 1fr; }
  .qb-accordion-item > :not(summary) { min-height: 0; min-width: 0; transition: padding var(--qb-duration-base) var(--qb-ease); }
  .qb-accordion-item:not([open]) > :not(summary) { padding-block: 0 !important; }
}
/* ---- end of accordion --------------------------------------------------- */

/* ---- table -------------------------------------------------------------- */
.qb-table { width: 100%; min-width: 0; --qb-table-line: var(--qb-border-width, 1px) solid var(--qb-border); }
.qb-table-scroll { overflow-x: auto; overscroll-behavior-x: contain; }
.qb-table-scroll:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
.qb-table table { width: 100%; border-collapse: collapse; text-align: start; }
.qb-table caption { padding-bottom: var(--qb-gap-2xs); text-align: start; font-weight: 600; color: var(--qb-heading); }
.qb-table :is(th, td) { padding: var(--qb-gap-2xs) var(--qb-gap-xs); text-align: start; vertical-align: top; white-space: pre-line; }
.qb-table th { font-weight: 600; color: var(--qb-heading); }
.qb-table thead th { vertical-align: bottom; }
.qb-table [data-align="center"] { text-align: center; }
.qb-table [data-align="end"] { text-align: end; font-variant-numeric: tabular-nums; }
.qb-table[data-borders="rows"] tr { border-bottom: var(--qb-table-line); }
.qb-table[data-borders="rows"] tbody tr:last-child { border-bottom: 0; }
.qb-table[data-borders="grid"] :is(th, td) { border: var(--qb-table-line); }
.qb-table[data-stripe] tbody tr:nth-child(odd) { background: color-mix(in oklab, var(--qb-text) 5%, transparent); }
@media (max-width: 767px) {
  .qb-table[data-responsive="scroll"] :is(th, td) { min-width: 8rem; }
  .qb-table[data-responsive="stack"] :is(table, caption, tbody, tr, th, td) { display: block; }
  .qb-table[data-responsive="stack"] thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .qb-table[data-responsive="stack"] .qb-table-scroll { position: relative; }
  .qb-table[data-responsive="stack"] tbody { display: grid; gap: var(--qb-gap-xs); }
  .qb-table[data-responsive="stack"] tbody tr { border: var(--qb-table-line); border-radius: var(--qb-radius-md); padding: var(--qb-gap-2xs) 0; }
  .qb-table[data-responsive="stack"] tbody :is(th, td) { border: 0; text-align: start; padding-block: var(--qb-gap-3xs); overflow-wrap: anywhere; }
  .qb-table[data-responsive="stack"] tbody td:empty { display: none; }
  .qb-table[data-responsive="stack"] td[data-label]::before { content: attr(data-label); display: block; font-size: var(--qb-step-n1); font-weight: 600; color: var(--qb-text-muted); }
}
/* ---- end of table ------------------------------------------------------- */

/* ---- callout ------------------------------------------------------------ */
.qb-callout { --qb-callout-tone: var(--qb-primary); display: flex; align-items: flex-start; gap: var(--qb-gap-xs); width: 100%; min-width: 0; padding: var(--qb-gap-sm); border-radius: var(--qb-radius-md); border: var(--qb-border-width, 1px) solid color-mix(in oklab, var(--qb-callout-tone) 35%, transparent); background: color-mix(in oklab, var(--qb-callout-tone) 9%, transparent); }
.qb-callout[data-tone="note"] { --qb-callout-tone: var(--qb-text); }
.qb-callout[data-tone="warning"] { --qb-callout-tone: oklch(0.72 0.16 65); }
.qb-callout > .qb-prose { flex: 1; min-width: 0; }
/* Mixed with the text colour, so the icon is readable on light and dark alike. */
.qb-callout-icon { flex: none; margin-top: 0.1em; color: color-mix(in oklab, var(--qb-callout-tone) 70%, var(--qb-text)); }
/* ---- end of callout ----------------------------------------------------- */

.qb-marquee { display: flex; overflow: hidden; user-select: none; gap: 0; --qb-marquee-duration: 30s; }
.qb-marquee[data-speed="slow"] { --qb-marquee-duration: 50s; }
.qb-marquee[data-speed="fast"] { --qb-marquee-duration: 16s; }
.qb-marquee-run {
  display: flex; flex: none; min-width: 100%; justify-content: space-around; align-items: center; gap: var(--qb-gap-lg);
  padding-inline-end: var(--qb-gap-lg); list-style: none; margin: 0;
  animation: qb-marquee var(--qb-marquee-duration) linear infinite;
}
.qb-marquee[data-reverse] .qb-marquee-run { animation-direction: reverse; }
.qb-marquee:hover .qb-marquee-run { animation-play-state: paused; }
.qb-marquee-item { display: inline-flex; align-items: center; gap: var(--qb-gap-lg); white-space: nowrap; }
@keyframes qb-marquee { to { transform: translateX(-100%); } }
@media (prefers-reduced-motion: reduce) { .qb-marquee-run { animation: none; } .qb-marquee { flex-wrap: wrap; } }

.qb-logos { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: var(--qb-gap-lg) var(--qb-gap-xl); list-style: none; padding: 0; }
.qb-logo-item img { height: var(--qb-logo-h, 2.5rem); width: auto; object-fit: contain; }
.qb-logos[data-size="sm"] { --qb-logo-h: 1.75rem; }
.qb-logos[data-size="lg"] { --qb-logo-h: 3.5rem; }
.qb-logos[data-mono] img { filter: grayscale(1); opacity: 0.7; transition: opacity var(--qb-duration-fast), filter var(--qb-duration-fast); }
.qb-logos[data-mono] li:hover img { filter: none; opacity: 1; }
.qb-logo-item > span { ${typeStep("1")} color: var(--qb-text-muted); }

.qb-gallery { list-style: none; padding: 0; }
.qb-gallery figure { display: flex; flex-direction: column; gap: var(--qb-gap-3xs); }
.qb-gallery img { width: 100%; aspect-ratio: var(--qb-media-aspect, auto); object-fit: cover; border-radius: var(--qb-media-radius); }
.qb-gallery[data-layout="masonry"] { display: block; column-gap: var(--qb-gap-xs); }
.qb-gallery[data-layout="masonry"] > li { break-inside: avoid; margin-bottom: var(--qb-gap-xs); }
${stepRules("cols", { base: 2, md: 3 }, (cols) => `.qb-gallery[data-layout="masonry"] { columns: ${cols}; }`)}
.qb-gallery-open { all: unset; display: block; cursor: zoom-in; width: 100%; }
.qb-gallery-open:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
.qb-lightbox { border: 0; padding: 0; background: transparent; max-width: 92vw; max-height: 92vh; overflow: visible; }
.qb-lightbox::backdrop { background: rgb(0 0 0 / 0.85); }
.qb-lightbox img { max-width: 92vw; max-height: 92vh; object-fit: contain; border-radius: var(--qb-radius-md); }
.qb-lightbox-close { position: absolute; top: -2.75rem; right: 0; background: none; border: 0; color: #fff; cursor: pointer; }
/* ---- gallery spotlight --------------------------------------------------- */
.qb-spotlight { display: grid; gap: var(--qb-gap-xs); min-width: 0; }
.qb-spotlight-stage > li[hidden] { display: none; }
/* Empty space around a narrower picture still opens nothing: the button hugs the frame, the picture is centred in it. */
.qb-spotlight-stage figure > :is(button, img, .qb-empty) { width: 100%; aspect-ratio: var(--qb-spotlight-frame); max-height: min(44rem, 80svh); }
.qb-spotlight-stage figure > button { display: grid; grid-template-rows: minmax(0, 1fr); }
.qb-spotlight-stage figure > button > img { height: 100%; min-height: 0; aspect-ratio: auto; }
.qb-spotlight[data-fit="contain"] .qb-spotlight-stage figure { align-items: center; }
.qb-spotlight[data-fit="contain"] .qb-spotlight-stage figure > button { place-items: center; container-type: size; }
.qb-spotlight[data-fit="contain"] .qb-spotlight-stage figure > button > img { object-fit: contain; }
/* As large as the frame allows in its own shape, so the rounded corners are the picture's. */
.qb-spotlight[data-fit="contain"] .qb-spotlight-stage figure > button > img[style*="--qb-ratio"] { width: min(100cqw, 100cqh * var(--qb-ratio)); height: auto; aspect-ratio: var(--qb-ratio); }
.qb-spotlight[data-fit="contain"] .qb-spotlight-stage figure > img { object-fit: contain; }
.qb-spotlight-stage figcaption { text-align: center; }
.qb-spotlight-thumbs { display: flex; gap: var(--qb-gap-2xs); justify-content: safe center; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; list-style: none; padding: 4px; }
.qb-spotlight-thumbs > li { flex: none; }
.qb-spotlight-thumbs a { display: block; width: clamp(3.5rem, 12vw, 5rem); aspect-ratio: 1; border-radius: min(var(--qb-media-radius), 1rem); overflow: hidden; background: color-mix(in oklab, var(--qb-text) 8%, transparent); opacity: 0.6; transition: opacity var(--qb-duration-fast) var(--qb-ease); }
.qb-spotlight-thumbs a:is(:hover, [aria-current]) { opacity: 1; }
.qb-spotlight-thumbs a[aria-current] { outline: 2px solid var(--qb-primary); outline-offset: 2px; }
.qb-spotlight-thumbs a:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; opacity: 1; }
.qb-spotlight-thumbs img { width: 100%; height: 100%; object-fit: cover; }
@media (prefers-reduced-motion: no-preference) {
  .qb-spotlight[data-live] .qb-spotlight-stage > li { transition: opacity var(--qb-duration-base) var(--qb-ease); }
  @starting-style { .qb-spotlight[data-live] .qb-spotlight-stage > li { opacity: 0; } }
}
/* ---- end of gallery spotlight -------------------------------------------- */
.qb-compare { position: relative; overflow: hidden; border-radius: var(--qb-media-radius); aspect-ratio: var(--qb-media-aspect, 16/9); --qb-pos: 50%; }
.qb-compare img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.qb-compare-before { position: absolute; inset: 0; clip-path: inset(0 calc(100% - var(--qb-pos)) 0 0); }
.qb-compare-before::after { content: ""; position: absolute; top: 0; bottom: 0; left: var(--qb-pos); width: 2px; background: #fff; box-shadow: 0 0 8px rgb(0 0 0 / 0.4); }
.qb-compare-range { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: ew-resize; margin: 0; }

.qb-steps { display: grid; gap: var(--qb-gap-lg); list-style: none; padding: 0; counter-reset: qb-step; }
@media (min-width: 1024px) { .qb-steps[data-layout="horizontal"] { grid-template-columns: repeat(var(--qb-cols-lg, 3), minmax(0, 1fr)); } }
.qb-step { display: flex; gap: var(--qb-gap-sm); align-items: flex-start; }
.qb-steps[data-layout="horizontal"] .qb-step { flex-direction: column; }
.qb-step-marker {
  display: grid; place-items: center; width: 2.75rem; height: 2.75rem; flex: none; border-radius: 9999px;
  background: var(--qb-primary); color: var(--qb-on-primary); font-size: var(--qb-step-1);
}
.qb-step > div { display: flex; flex-direction: column; gap: var(--qb-gap-3xs); }

.qb-plan {
  position: relative; display: flex; flex-direction: column; gap: var(--qb-gap-sm); padding: var(--qb-gap-lg);
  border-radius: var(--qb-radius-xl); border: var(--qb-border-width, 1px) solid var(--qb-border); height: 100%;
}
.qb-plan[data-highlighted] { border: 2px solid var(--qb-primary); box-shadow: 0 12px 40px -12px color-mix(in oklab, var(--qb-primary) 40%, transparent); }
.qb-plan > .qb-badge { position: absolute; top: 0; left: 50%; translate: -50% -50%; }
.qb-member { display: flex; flex-direction: column; gap: var(--qb-gap-3xs); }
.qb-member img { width: 100%; aspect-ratio: var(--qb-media-aspect, 3/4); object-fit: cover; border-radius: var(--qb-radius-lg); margin-bottom: var(--qb-gap-xs); }
.qb-member a { color: inherit; text-decoration: none; }

/* ---- forms ------------------------------------------------------------- */
.qb-input {
  width: 100%; font: inherit; color: var(--qb-text); background: var(--qb-background);
  border: var(--qb-border-width, 1px) solid var(--qb-border); border-radius: var(--qb-radius-md);
  padding: 0.7em 0.9em; min-height: 2.75rem;
}
.qb-input:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 1px; }
textarea.qb-input { resize: vertical; }
.qb-newsletter { display: flex; flex-direction: column; gap: var(--qb-gap-sm); max-width: 40rem; }
.qb-newsletter[data-align="center"] { margin-inline: auto; align-items: center; text-align: center; }
.qb-newsletter .qb-section-header { margin-bottom: 0; }
.qb-form-inline { display: flex; gap: var(--qb-gap-2xs); width: 100%; }
.qb-form-inline[data-layout="stacked"], .qb-newsletter .qb-form-inline { flex-wrap: wrap; }
.qb-form-inline .qb-input { flex: 1 1 14rem; }
.qb-form-inline[data-layout="stacked"] > * { flex-basis: 100%; }
.qb-contact { display: grid; gap: var(--qb-gap-xl); }
@media (min-width: 1024px) { .qb-contact[data-aside] { grid-template-columns: 2fr 3fr; } }
.qb-contact .qb-section-header { margin-bottom: 0; }
.qb-contact-details { list-style: none; padding: 0; display: flex; flex-direction: column; gap: var(--qb-gap-xs); }
.qb-contact-details li { display: flex; gap: 0.75em; align-items: flex-start; }
.qb-contact-details svg { color: var(--qb-primary); margin-top: 0.2em; flex: none; }
.qb-contact-details a { color: inherit; }
.qb-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--qb-gap-sm); align-content: start; }
.qb-field { display: flex; flex-direction: column; gap: 0.4em; grid-column: span 2; }
@media (min-width: 768px) { .qb-field[data-width="half"] { grid-column: span 1; } }
.qb-field label { ${typeStep("-1")} font-weight: 600; }
.qb-form > .qb-button { grid-column: span 2; justify-self: start; }
.qb-form-error { grid-column: 1 / -1; flex-basis: 100%; margin: 0; color: #b42318; }
.qb-form[data-state="sending"], .qb-form-inline[data-state="sending"] { opacity: .6; pointer-events: none; }
.qb-form-success { margin: 0; padding: var(--qb-gap-sm); border-radius: var(--qb-radius-md); background: color-mix(in oklab, var(--qb-text) 6%, transparent); }

/* ---- live chat --------------------------------------------------------- */
.qb-chat { position: fixed; z-index: 60; bottom: 1.25rem; inset-inline-end: 1.25rem; display: flex; flex-direction: column; align-items: flex-end; gap: 0.75rem; font-size: var(--qb-step-n1); }
.qb-chat[data-position="left"] { inset-inline: 1.25rem auto; align-items: flex-start; }
.qb-chat[data-preview] { position: relative; inset: auto; padding: var(--qb-gap-sm); align-items: flex-end; }
.qb-chat-launcher {
  position: relative; display: inline-flex; align-items: center; gap: 0.5em; border: 0; cursor: pointer; font: inherit; font-weight: 600;
  padding: 0.85em; border-radius: var(--qb-radius-full); background: var(--qb-primary); color: var(--qb-on-primary);
  box-shadow: 0 10px 30px -10px color-mix(in oklab, var(--qb-primary) 60%, transparent);
  transition: transform var(--qb-duration-fast) var(--qb-ease);
}
.qb-chat-launcher:hover { transform: translateY(-1px); }
.qb-chat-launcher:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 3px; }
.qb-chat-launcher-label { display: none; padding-inline-end: 0.25em; }
@media (min-width: 1024px) { .qb-chat-launcher[aria-expanded="false"] { padding-inline: 1em 1.2em; } .qb-chat-launcher[aria-expanded="false"] .qb-chat-launcher-label { display: inline; } }
.qb-chat-badge {
  position: absolute; top: -0.3em; inset-inline-end: -0.3em; min-width: 1.4em; height: 1.4em; padding-inline: 0.35em; border-radius: var(--qb-radius-full);
  display: grid; place-items: center; font-size: 0.75em; background: var(--qb-accent); color: var(--qb-on-accent); border: 2px solid var(--qb-background);
}
.qb-chat-panel {
  display: flex; flex-direction: column; width: min(24rem, calc(100vw - 2.5rem)); height: min(34rem, calc(100dvh - 7rem));
  background: var(--qb-background); color: var(--qb-text); border: var(--qb-border-width, 1px) solid var(--qb-border);
  border-radius: var(--qb-radius-lg); overflow: hidden; box-shadow: 0 24px 60px -20px rgb(0 0 0 / 0.35);
}
.qb-chat-head { display: flex; align-items: center; justify-content: space-between; padding: 0.85em 1em; background: var(--qb-primary); color: var(--qb-on-primary); }
.qb-chat-head > div { display: grid; gap: 0.1em; min-width: 0; }
.qb-chat-head small { font-size: 0.85em; opacity: 0.85; }
.qb-chat-suggestions { display: flex; flex-wrap: wrap; gap: 0.4em; margin-top: 0.2em; }
.qb-chat-suggestions button { min-height: 2.75rem; padding: 0.5em 0.9em; border: 1px solid var(--qb-border); border-radius: var(--qb-radius-full); background: var(--qb-background); color: var(--qb-text); font: inherit; text-align: start; cursor: pointer; }
.qb-chat-suggestions button:hover:not(:disabled) { border-color: currentColor; }
.qb-chat-suggestions button:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
.qb-chat-close { border: 0; background: transparent; color: inherit; font-size: 1.5em; line-height: 1; cursor: pointer; padding: 0 0.2em; }
.qb-chat-list { flex: 1; overflow-y: auto; margin: 0; padding: 1em; list-style: none; display: flex; flex-direction: column; gap: 0.6em; background: color-mix(in oklab, var(--qb-text) 3%, var(--qb-background)); }
.qb-chat-msg { max-width: 85%; align-self: flex-start; }
.qb-chat-msg p { margin: 0; padding: 0.6em 0.85em; border-radius: var(--qb-radius-md); white-space: pre-wrap; overflow-wrap: anywhere; background: var(--qb-surface); color: var(--qb-on-surface); }
.qb-chat-msg[data-author="customer"] { align-self: flex-end; }
.qb-chat-msg[data-author="customer"] p { background: var(--qb-primary); color: var(--qb-on-primary); }
.qb-chat-msg[data-pending] { opacity: 0.6; }
.qb-chat-name { display: block; margin: 0 0 0.2em 0.2em; font-size: 0.85em; color: var(--qb-text-muted); }
.qb-chat-form { display: flex; flex-direction: column; gap: 0.5em; padding: 0.75em; border-top: var(--qb-border-width, 1px) solid var(--qb-border); }
.qb-chat-contact { display: grid; gap: 0.4em; }
.qb-chat-contact p { margin: 0; color: var(--qb-text-muted); }
.qb-chat-contact .qb-input, .qb-chat-compose .qb-input { min-height: 0; padding: 0.55em 0.75em; }
.qb-chat-compose { display: flex; gap: 0.5em; align-items: flex-end; }
.qb-chat-compose textarea { resize: none; }
.qb-chat .qb-form-error { margin: 0; }
.qb-chat-msg[data-author="customer"] .qb-chat-files { justify-content: flex-end; }
.qb-chat-files { display: flex; flex-wrap: wrap; gap: 0.35em; margin-top: 0.3em; }
.qb-chat-image { display: block; border-radius: var(--qb-radius-md); overflow: hidden; border: var(--qb-border-width, 1px) solid var(--qb-border); }
.qb-chat-image img { display: block; max-width: 14rem; max-height: 10rem; object-fit: cover; }
.qb-chat-file { display: inline-flex; align-items: center; gap: 0.4em; max-width: 100%; padding: 0.45em 0.7em; border-radius: var(--qb-radius-md); background: var(--qb-surface); color: var(--qb-on-surface); text-decoration: none; overflow-wrap: anywhere; }
.qb-chat-file small { color: var(--qb-text-muted); white-space: nowrap; }
.qb-chat-file[data-gone] { opacity: 0.6; flex-direction: column; align-items: flex-start; gap: 0; }
a.qb-chat-file:hover { text-decoration: underline; }
.qb-chat-picked { display: flex; flex-wrap: wrap; gap: 0.35em; margin: 0; padding: 0; list-style: none; }
.qb-chat-picked li { display: inline-flex; align-items: center; gap: 0.3em; max-width: 100%; padding: 0.2em 0.3em 0.2em 0.6em; border-radius: 999px; background: color-mix(in oklab, var(--qb-text) 8%, var(--qb-background)); }
.qb-chat-picked span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 12rem; }
.qb-chat-picked button { border: 0; background: transparent; color: inherit; cursor: pointer; font-size: 1.1em; line-height: 1; padding: 0 0.2em; }
.qb-chat-attach { display: inline-grid; place-items: center; flex: none; width: 2.25rem; height: 2.25rem; border: 0; border-radius: var(--qb-radius-md); background: transparent; color: var(--qb-text-muted); cursor: pointer; }
.qb-chat-attach:hover:not(:disabled) { color: var(--qb-text); background: color-mix(in oklab, var(--qb-text) 6%, transparent); }
.qb-chat-attach:disabled { opacity: 0.4; cursor: default; }
.qb-chat-ai { display: inline-block; margin-inline-start: 0.3em; padding: 0.05em 0.5em; border-radius: var(--qb-radius-full); border: 1px solid var(--qb-border); font-size: 0.85em; }
.qb-chat-assistant { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.4em 0.75em; font-size: 0.85em; }
.qb-chat-assistant p { flex: 1 1 12em; margin: 0; color: var(--qb-text-muted); }
.qb-chat-person { flex: none; padding: 0.4em 0.8em; border: 1px solid currentColor; border-radius: var(--qb-radius-full); background: transparent; color: var(--qb-text); font: inherit; font-weight: 600; cursor: pointer; }
.qb-chat-person:hover:not(:disabled) { background: color-mix(in oklab, var(--qb-text) 6%, transparent); }
.qb-chat-person:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
.qb-chat-typing { display: inline-flex; gap: 0.3em; }
.qb-chat-typing i { width: 0.45em; height: 0.45em; border-radius: 50%; background: currentColor; opacity: 0.35; }
@media (prefers-reduced-motion: no-preference) {
  .qb-chat-typing i { animation: qb-chat-typing 1.2s infinite; }
  .qb-chat-typing i:nth-child(2) { animation-delay: 0.15s; }
  .qb-chat-typing i:nth-child(3) { animation-delay: 0.3s; }
}
@keyframes qb-chat-typing { 0%, 60%, 100% { opacity: 0.35; } 30% { opacity: 1; } }

/* ---- site & data ------------------------------------------------------- */
.qb-map { display: grid; gap: var(--qb-gap-lg); align-items: start; }
@media (min-width: 1024px) { .qb-map[data-details] { grid-template-columns: 1fr 2fr; } }
.qb-map .qb-section-header { margin-bottom: 0; }
.qb-map-frame { width: 100%; border: 0; border-radius: var(--qb-radius-lg); height: 24rem; }
.qb-map-frame[data-size="sm"] { height: 16rem; }
.qb-map-frame[data-size="lg"] { height: 36rem; }
.qb-booking-frame { position: relative; display: grid; width: 100%; overflow: hidden; background: var(--qb-surface); color: var(--qb-on-surface); }
.qb-booking-frame[data-border] { border: var(--qb-border-width) solid var(--qb-border); }
.qb-booking-frame > .qb-consent-gate { background: none; }
.qb-booking-frame .qb-consent-placeholder { border: 0; border-radius: inherit; }
.qb-booking-frame > :is(iframe, .qb-booking-widget) { position: absolute; inset: 0; width: 100%; height: 100%; }
.qb-booking-frame iframe { display: block; border: 0; }
.qb-booking-widget { display: grid; accent-color: var(--qb-primary); outline: none; }
.qb-booking-widget > iframe { width: 100% !important; height: 100% !important; }
.qb-booking-widget > a { place-self: center; padding: 1rem; color: var(--qb-link); }
.qb-booking-widget:has(> iframe) > a { display: none; }
.qb-booking-note { display: grid; place-content: center; justify-items: center; gap: var(--qb-gap-xs); padding: 1rem; text-align: center; font: 500 13px/1.4 ui-sans-serif, system-ui, sans-serif; color: var(--qb-text-muted); }
.qb-booking-note { max-width: 44ch; margin-inline: auto !important; }
.qb-booking-link[data-align="center"] { text-align: center; }
.qb-announcement { display: flex; justify-content: center; gap: var(--qb-gap-lg); flex-wrap: wrap; text-align: center; }
.qb-announcement-item a, .qb-announcement-item > span { display: inline-flex; align-items: center; gap: 0.5em; color: inherit; text-decoration: none; }
.qb-announcement-item { display: inline-flex; align-items: center; gap: 0.5em; }
.qb-products { list-style: none; padding: 0; }
.qb-product-card a { display: flex; flex-direction: column; gap: var(--qb-gap-3xs); color: inherit; text-decoration: none; position: relative; }
.qb-product-card img, .qb-product-card .qb-media-placeholder { width: 100%; aspect-ratio: var(--qb-media-aspect, 1/1); object-fit: contain; padding: 6%; background: var(--qb-surface); border-radius: var(--qb-radius-md); margin-bottom: var(--qb-gap-2xs); }
.qb-product-card .qb-badge { position: absolute; top: 0.6rem; left: 0.6rem; }
.qb-product-title { font-weight: 600; }
.qb-product-card a:hover img { transform: scale(1.02); }
.qb-product-card img { transition: transform var(--qb-duration-base) var(--qb-ease); }

/* ---- site chrome (header / footer) ------------------------------------ */
.qb-section[data-block="SiteHeader"] { z-index: 20; }
.qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-sticky]) { position: sticky; top: 0; background: var(--qb-background); }
/* overlay: no room of its own, the first section starts under it; only the header's own parts take clicks */
.qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-overlay]) { position: fixed; inset: 0 0 auto; background: transparent; pointer-events: none; }
.qb-site-header[data-overlay] > * { pointer-events: auto; }
:root:has(.qb-site-header[data-overlay]:not([data-pattern="sidebar"])) { --qb-header-h: 5rem; }
:root[data-qb-canvas] .qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-overlay]) { position: relative; inset: auto; }
:root[data-qb-canvas] .qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-overlay][data-tone="light"]) { background: var(--qb-ink-dark); }
:root[data-qb-canvas] .qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-overlay][data-tone="dark"]) { background: var(--qb-ink-light); }
.qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-hide-on-scroll]) { transform-origin: top center; transition: opacity 0.6s var(--qb-ease), scale 0.25s ease-out; }
.qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-hidden]) { opacity: 0; scale: 0.95; pointer-events: none; }
.qb-site-header[data-hidden] > * { pointer-events: none; }
.qb-site-header { position: relative; display: flex; align-items: center; gap: var(--qb-gap-lg); min-height: 3rem; padding-top: var(--qb-safe-top, 0px); }
@media (prefers-reduced-motion: no-preference) {
  :root:not([data-qb-header-seen], [data-qb-canvas]) .qb-site-header[data-entrance="drop"] { animation: qb-header-drop 0.6s cubic-bezier(0.22, 1, 0.36, 1) backwards; transform-origin: top center; }
}
@keyframes qb-header-drop { from { opacity: 0; translate: 0 -12px; scale: 0.95; } }
.qb-site-brand { display: inline-flex; align-items: center; color: var(--qb-heading); text-decoration: none; font-family: var(--qb-font-heading, inherit); font-size: var(--qb-step-1); font-weight: 700; letter-spacing: 0.02em; flex-shrink: 0; }
.qb-site-brand img { display: block; height: 2.5rem; width: auto; }
${stepRules("logo-h", {}, (h) => `.qb-site-header[data-logo-height] .qb-site-brand img { height: ${h}; }`)}
${stepRules("logo-x", {}, (x) => `.qb-site-header[data-logo-shift] > .qb-site-brand { margin-inline-start: ${x}; }`)}
${stepRules("logo-y", {}, (y) => `.qb-site-header[data-logo-shift] > .qb-site-brand { margin-block: ${y} calc(${y} * -1); }`)}
.qb-site-brand img[data-on="light"] { display: var(--qb-on-light, block); }
.qb-site-brand img[data-on="dark"] { display: var(--qb-on-dark, none); }
.qb-site-mode [data-on="light"] { display: var(--qb-on-light, block); }
.qb-site-mode [data-on="dark"] { display: var(--qb-on-dark, none); }
.qb-site-nav { flex: 1; min-width: 0; }
.qb-site-nav-list { display: flex; flex-wrap: nowrap; white-space: nowrap; align-items: center; --qb-site-gap-std: var(--qb-gap-md); gap: var(--qb-gap-xs) var(--qb-site-gap, var(--qb-site-gap-std)); list-style: none; margin: 0; padding: 0; }
${stepRules("nav-gap", {}, (gap) => `.qb-site-nav-list[data-spaced] { --qb-site-gap: ${gap}; }`)}
.qb-site-nav-list a, .qb-site-dropdown > summary { color: inherit; text-decoration: none; font-weight: var(--qb-nav-weight, 500); cursor: pointer; }
${stepRules("nav-size", {}, (size) => `.qb-site-nav-list[data-sized] { font-size: ${size}; }`)}
.qb-site-header:not([data-pattern="sidebar"]) .qb-site-nav-list:is([data-align="center"], [data-align="center-bar"]) { justify-content: safe center; }
.qb-site-header:not([data-pattern="sidebar"]) .qb-site-nav-list[data-align="end"] { justify-content: safe end; }
/* Opposite margins: the room for the links stays the same, and dropdowns keep the header as their frame. */
${stepRules("nav-x", {}, (x) => `.qb-site-header[data-links-shift]:not([data-pattern="sidebar"]) .qb-site-nav { margin-inline: ${x} calc(${x} * -1); }`)}
.qb-site-nav-list a:hover, .qb-site-dropdown > summary:hover, .qb-site-dropdown[open] > summary { color: var(--qb-primary); }
.qb-site-dropdown { position: relative; }
.qb-site-dropdown > summary, .qb-site-panel-list summary { list-style: none; display: inline-flex; align-items: center; gap: 0.25em; }
.qb-site-dropdown > summary::-webkit-details-marker, .qb-site-panel-list summary::-webkit-details-marker { display: none; }
.qb-site-dropdown > summary svg, .qb-site-panel-list summary svg { transition: rotate var(--qb-duration-fast) var(--qb-ease); }
.qb-site-dropdown[open] > summary svg, .qb-site-panel-list details[open] > summary svg { rotate: 180deg; }
.qb-site-dropdown > ul, .qb-site-mega {
  position: absolute; z-index: 30; top: calc(100% + 0.5rem); left: 0; min-width: 14rem; list-style: none; margin: 0;
  padding: var(--qb-gap-xs); display: grid; gap: 2px; background: var(--qb-surface); color: var(--qb-on-surface); white-space: normal;
  border: var(--qb-border-width) solid var(--qb-border); border-radius: var(--qb-radius-md); box-shadow: 0 12px 32px rgb(0 0 0 / 0.12);
  transition: opacity var(--qb-nav-in) var(--qb-ease), translate var(--qb-nav-in) var(--qb-ease);
}
@starting-style { .qb-site-dropdown[open] > ul, .qb-site-dropdown[open] > .qb-site-mega { opacity: 0; translate: 0 -0.35rem; } }
.qb-site-dropdown > ul a { display: block; padding: 0.4em 0.6em; border-radius: var(--qb-radius-sm, 4px); }
.qb-site-dropdown > ul a:hover, .qb-site-mega ul a:hover { background: color-mix(in oklab, var(--qb-primary) 10%, transparent); color: inherit; }

/* current page: an underline per link, or one bar that the runtime slides between them */
.qb-site-nav-list[data-indicator] > li > a, .qb-site-nav-list[data-indicator] > li > details > summary { position: relative; }
.qb-site-nav-list[data-indicator] > li > a::after, .qb-site-nav-list[data-indicator] > li > details > summary::after {
  content: ""; position: absolute; inset: auto 0 -0.3em; height: 2px; border-radius: 1px; background: currentColor; scale: 0 1; transition: scale var(--qb-duration-fast) var(--qb-ease);
}
.qb-site-nav-list[data-indicator] > li > :is(a[aria-current], a:hover)::after,
.qb-site-nav-list[data-indicator] > li > details > :is(summary[aria-current], summary:hover)::after { scale: 1 1; }
.qb-site-nav[data-live] .qb-site-nav-list > li > a::after, .qb-site-nav[data-live] .qb-site-nav-list > li > details > summary::after { content: none; }
.qb-site-nav-bar { position: absolute; top: 0; left: 0; width: 0; height: 2px; border-radius: 1px; background: var(--qb-site-ink, currentColor); opacity: 0; pointer-events: none; }
.qb-site-nav[data-live] > .qb-site-nav-bar { transition: translate 0.45s cubic-bezier(0.22, 1, 0.36, 1), width 0.45s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease; }
.qb-site-nav[data-live] > .qb-site-nav-bar[data-on] { opacity: 1; }

/* lines between links: drawn in the middle of the gap, without taking room */
.qb-site-nav-list[data-separators] > li { display: flex; align-items: center; }
.qb-site-nav-list[data-separators] > li + li::before {
  content: ""; flex: none; width: 0.8px; height: 0.75rem; background: var(--qb-site-ink, currentColor); opacity: 0.5;
  margin-inline: calc(var(--qb-site-gap, var(--qb-site-gap-std)) / -2 - 0.4px) calc(var(--qb-site-gap, var(--qb-site-gap-std)) / 2 - 0.4px);
}

/* mega: the panel spans the header, links in columns, optional feature tile */
.qb-site-nav-item[data-mega], .qb-site-nav-item[data-mega] > .qb-site-dropdown { position: static; }
.qb-site-mega { left: 0; right: 0; padding: var(--qb-gap-md); gap: var(--qb-gap-md); grid-template-columns: minmax(0, 1fr); }
.qb-site-mega[data-feature] { grid-template-columns: minmax(0, 1fr) minmax(12rem, 18rem); }
.qb-site-mega ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--qb-gap-2xs) var(--qb-gap-sm); grid-template-columns: repeat(var(--qb-mega-cols, 3), minmax(0, 1fr)); align-content: start; }
.qb-site-mega ul a { display: grid; gap: 0.15em; padding: 0.6em 0.75em; border-radius: var(--qb-radius-sm, 4px); }
.qb-site-mega ul strong { font-weight: 600; color: var(--qb-heading); }
.qb-site-mega ul span { font-weight: 400; font-size: var(--qb-step-n1, 0.875rem); color: var(--qb-text-muted); }
.qb-site-mega-all { position: relative; display: flex; align-items: end; overflow: hidden; border-radius: var(--qb-radius-sm, 4px); min-height: 3rem; padding: 0.75em; font-weight: 600; }
.qb-site-mega[data-feature] .qb-site-mega-all { min-height: 11rem; color: #fff; }
.qb-site-mega-all img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: scale var(--qb-duration-slow) var(--qb-ease); }
.qb-site-mega[data-feature] .qb-site-mega-all::before { content: ""; position: absolute; inset: 0; z-index: 1; background: linear-gradient(to top, rgb(0 0 0 / 0.55), transparent 60%); }
.qb-site-mega-all span { position: relative; z-index: 2; display: inline-flex; align-items: center; gap: 0.35em; }
.qb-site-mega-all:hover img { scale: 1.04; }
.qb-site-mega:not([data-feature]) .qb-site-mega-all { min-height: 0; padding: 0.4em 0.75em; color: var(--qb-primary); }

.qb-site-actions { display: flex; align-items: center; gap: var(--qb-gap-sm); margin-inline-start: auto; }
.qb-site-search { display: flex; align-items: center; gap: 0.4em; padding: 0.35em 0.75em; border: var(--qb-border-width) solid var(--qb-border); border-radius: var(--qb-radius-full); }
.qb-site-search input { border: 0; outline: 0; background: transparent; color: inherit; font: inherit; width: clamp(6rem, 10vw, 12rem); min-width: 0; }
.qb-site-icon { display: inline-flex; color: inherit; padding: 0.35em; border-radius: var(--qb-radius-full); border: 0; background: none; font: inherit; cursor: pointer; }
.qb-site-icon:hover { color: var(--qb-primary); }
.qb-site-search-icon { display: none; }
.qb-site-lang { display: inline-flex; align-items: center; font-size: var(--qb-step-n1); letter-spacing: 0.08em; }
.qb-site-lang a { padding: 0.35em 0.45em; color: var(--qb-muted); text-decoration: none; }
.qb-site-lang a + a { border-inline-start: var(--qb-border-width) solid var(--qb-border); }
.qb-site-lang a:hover { color: var(--qb-primary); }
.qb-site-lang a[aria-current] { color: var(--qb-text); font-weight: 600; }

/* tone: the ink of the bar itself. Dropdowns and the menu panel keep the scheme's colours. */
.qb-site-header[data-tone="light"] { --qb-site-ink: var(--qb-ink-light); }
.qb-site-header[data-tone="dark"] { --qb-site-ink: var(--qb-ink-dark); }
.qb-site-header[data-tone] > .qb-site-brand,
.qb-site-header[data-tone] .qb-site-nav-list > li > :is(a, a:hover),
.qb-site-header[data-tone] .qb-site-nav-list > li > .qb-site-dropdown > summary,
.qb-site-header[data-tone] > .qb-site-actions > :is(.qb-site-icon, .qb-site-search, .qb-site-account),
.qb-site-header[data-tone] > .qb-site-actions > .qb-site-lang a { color: var(--qb-site-ink); }
.qb-site-header[data-tone] > .qb-site-actions > .qb-site-lang a + a { border-color: color-mix(in oklab, var(--qb-site-ink) 45%, transparent); }
.qb-site-header[data-page-tone="dark"] > .qb-site-actions > .qb-site-cta { --qb-btn-fg: var(--qb-primary-ink-dark); }
.qb-site-header[data-tone] > .qb-site-actions > .qb-site-search { border-color: color-mix(in oklab, var(--qb-site-ink) 45%, transparent); }
.qb-site-header[data-tone] .qb-site-nav-list > li > a:hover,
.qb-site-header[data-tone] .qb-site-nav-list > li > .qb-site-dropdown > summary:hover,
.qb-site-header[data-tone] > .qb-site-actions > .qb-site-icon:hover,
.qb-site-header[data-tone] > .qb-site-actions > .qb-site-lang a:not([aria-current]) { opacity: 0.8; }
.qb-site-header[data-tone="light"] > .qb-site-brand { --qb-on-light: none; --qb-on-dark: block; }
.qb-site-header[data-tone="dark"] > .qb-site-brand { --qb-on-light: block; --qb-on-dark: none; }
@media (max-width: 1400px) { .qb-site-search { display: none; } .qb-site-search-icon { display: inline-flex; } }
.qb-site-menu-toggle { display: none; }
.qb-site-menu-toggle[data-size="sm"] { font-size: 0.85em; }
.qb-site-menu-toggle[data-size="lg"] { font-size: 1.25em; }
.qb-site-menu-toggle[data-look] {
  --qb-toggle-h: 2.75rem; align-items: center; justify-content: center; box-sizing: border-box; flex: none; padding: 0; font-size: 1rem;
  height: var(--qb-toggle-h); width: calc(var(--qb-toggle-h) + 0.375rem); border-radius: var(--qb-radius-md); border: max(1px, var(--qb-border-width)) solid currentColor;
}
.qb-site-menu-toggle[data-look][data-size="sm"] { --qb-toggle-h: 2.5rem; }
.qb-site-menu-toggle[data-look][data-size="lg"] { --qb-toggle-h: 3.25rem; }
.qb-site-menu-toggle[data-look] svg { width: 1em; height: 1em; }
.qb-site-menu-toggle[data-look][data-size="lg"] svg { width: 1.25em; height: 1.25em; }
.qb-site-header .qb-site-actions > .qb-site-menu-toggle.qb-site-icon[data-look="filled"] { background: var(--qb-primary); border-color: var(--qb-primary); color: var(--qb-on-primary); }
.qb-site-header .qb-site-actions[data-gap] { gap: var(--qb-actions-gap); }
${stepRules("bar-h", {}, (h) => `.qb-site-header[data-bar-height] { min-height: ${h}; }`)}
${stepRules("bar-px", {}, (px) => `.qb-site-header[data-sides] { padding-inline: ${px}; }`)}
${["sm", "md", "lg", "xl"].map((r) => `.qb-section[data-block="SiteHeader"]:has(.qb-site-header[data-corners="${r}"]) { border-radius: 0 0 var(--qb-radius-${r}) var(--qb-radius-${r}); }`).join("\n")}
${stepRules("cta-icon", {}, (size) => `.qb-site-cta[data-icon-sized] svg { width: ${size}; height: ${size}; }`)}
.qb-site-header[data-collapse="always"] .qb-site-menu-toggle, .qb-site-header[data-overflow="menu"] .qb-site-menu-toggle { display: inline-flex; }
.qb-site-header[data-overflow] .qb-site-search { display: none; }
.qb-site-header[data-overflow] .qb-site-search-icon { display: inline-flex; }
.qb-site-header[data-overflow="menu"] .qb-site-nav { visibility: hidden; height: 0; overflow: hidden; }
${headerBarCss()}
@media (max-width: 640px) {
  .qb-site-header { gap: var(--qb-gap-sm); }
  .qb-site-actions { gap: var(--qb-gap-2xs); }
  .qb-site-actions > .qb-site-cta:not([data-phone]) { display: none; }
  .qb-site-actions > .qb-site-account > span { display: none; }
  .qb-site-actions > .qb-site-account { padding: 0.35em; border: 0; background: none; color: inherit; }
}

@media (max-width: 767px) {
  .qb-site-actions > .qb-site-cta[data-phone="icon"] { min-width: 2.75rem; min-height: 2.75rem; padding: 0.5rem 0.75rem; justify-content: center; }
  .qb-site-actions > .qb-site-cta[data-phone="icon"]:not([data-size="sm"]) { padding-inline: 1.25rem; }
  .qb-site-actions > .qb-site-cta[data-phone="icon"] > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}

/* menu panel: a native popover in the top layer; motion from theme.motion.nav */
.qb-site-menu-panel {
  --qb-nav-dx: 1; --qb-nav-dy: 0; --qb-nav-ox: 100%; --qb-nav-oy: 0%;
  position: fixed; inset: 0 0 0 auto; margin: 0; border: 0; box-sizing: border-box;
  width: min(26rem, 88vw); max-width: none; height: 100dvh; max-height: none; overflow: auto; overscroll-behavior: contain;
  --qb-menu-pad: calc(var(--qb-gap-md) + var(--qb-safe-top, 0px)) var(--qb-gap-lg) calc(var(--qb-gap-lg) + var(--qb-safe-bottom, 0px));
  padding: var(--qb-menu-pad); flex-direction: column; gap: var(--qb-gap-lg);
  background: var(--qb-surface); color: var(--qb-on-surface); box-shadow: 0 0 48px rgb(0 0 0 / 0.18);
  font-family: var(--qb-font-body, inherit);
  transition-property: transform, opacity, clip-path, display, overlay;
  transition-duration: var(--qb-nav-out, 220ms); transition-timing-function: var(--qb-ease);
  transition-behavior: allow-discrete;
}
.qb-site-menu-panel:popover-open { display: flex; transform: none; opacity: 1; transition-duration: var(--qb-nav-in, 380ms); }
.qb-site-menu-panel[data-side="left"] { --qb-nav-dx: -1; --qb-nav-ox: 0%; inset: 0 auto 0 0; }
.qb-site-menu-panel[data-side="top"] { --qb-nav-dx: 0; --qb-nav-dy: -1; --qb-nav-ox: 50%; inset: 0 0 auto 0; width: 100%; height: auto; max-height: 85dvh; }
.qb-site-menu-panel[data-side="bottom"] { --qb-nav-dx: 0; --qb-nav-dy: 1; --qb-nav-ox: 50%; --qb-nav-oy: 100%; inset: auto 0 0 0; width: 100%; height: auto; max-height: 85dvh; border-radius: var(--qb-radius-lg, 16px) var(--qb-radius-lg, 16px) 0 0; }
${stepRules("sheet-w", { base: "min(26rem, 88vw)" }, (w) => `.qb-site-menu-panel[data-menu="sheet"]:not([data-side="top"], [data-side="bottom"]) { width: ${w}; }`)}
.qb-site-menu-panel[data-menu="sheet"][data-side="right"] { border-radius: var(--qb-sheet-radius, 0px) 0 0 var(--qb-sheet-radius, 0px); }
.qb-site-menu-panel[data-menu="sheet"][data-side="left"] { border-radius: 0 var(--qb-sheet-radius, 0px) var(--qb-sheet-radius, 0px) 0; }
.qb-site-menu-panel[data-menu="sheet"][data-side="top"] { border-radius: 0 0 var(--qb-sheet-radius, 0px) var(--qb-sheet-radius, 0px); }
.qb-site-menu-panel[data-menu="sheet"][data-side="bottom"] { --qb-sheet-corner: var(--qb-sheet-radius, var(--qb-radius-lg, 16px)); border-radius: var(--qb-sheet-corner) var(--qb-sheet-corner) 0 0; }
.qb-site-menu-panel[data-menu="sheet"][data-ground] { -webkit-backdrop-filter: blur(var(--qb-sheet-blur)); backdrop-filter: blur(var(--qb-sheet-blur)); }
.qb-site-menu-panel[data-menu="sheet"][data-ground="glass"] { background: color-mix(in oklab, var(--qb-surface) 80%, transparent); }
.qb-site-menu-panel[data-menu="sheet"][data-ground="glass"][data-scheme] { background: color-mix(in oklab, var(--qb-background) 80%, transparent); }
.qb-site-menu-panel[data-menu="sheet"][data-ground="surface"] { background: transparent; }
.qb-site-menu-panel[data-menu="drop"] { box-shadow: 0 16px 40px rgb(0 0 0 / 0.14); }
.qb-site-menu-panel[data-menu="fullscreen"] { inset: 0; width: 100%; height: 100dvh; max-height: none; border-radius: 0; box-shadow: none; --qb-menu-pad: calc(var(--qb-gap-md) + var(--qb-safe-top, 0px)) clamp(1.25rem, 6vw, 6rem) calc(var(--qb-gap-xl) + var(--qb-safe-bottom, 0px)); }
.qb-site-menu-panel::backdrop { background: rgb(0 0 0 / 0); transition: background-color var(--qb-nav-out, 220ms), display var(--qb-nav-out, 220ms) allow-discrete, overlay var(--qb-nav-out, 220ms) allow-discrete; }
.qb-site-menu-panel:popover-open::backdrop { background: rgb(0 0 0 / 0.35); transition-duration: var(--qb-nav-in, 380ms); }
.qb-site-menu-panel[data-menu="fullscreen"]:popover-open::backdrop { background: rgb(0 0 0 / 0); }
@starting-style { .qb-site-menu-panel:popover-open::backdrop { background: rgb(0 0 0 / 0); } }
html:has(.qb-site-menu-panel:popover-open:is([data-menu="sheet"], [data-menu="fullscreen"])) { overflow: hidden; }

/* Studio: no popover there, because the top layer would cover the selection frame. The runtime sets data-canvas-open. */
.qb-site-menu-panel:not([popover], [data-canvas-open]) { display: none; }
.qb-site-menu-panel.qb-site-menu-panel[data-canvas-open][data-exit] { display: flex; transform: none; opacity: 1; clip-path: none; }
:root[data-qb-canvas] .qb-site-menu-foot:empty { display: block; }
:root[data-qb-canvas] .qb-site-header [popovertarget] { pointer-events: auto; }

/* leave = the closed state, enter = the starting style */
.qb-site-menu-panel[data-exit="slide"]:not(:popover-open) { transform: translate(calc(var(--qb-nav-dx) * 100%), calc(var(--qb-nav-dy) * 100%)); }
.qb-site-menu-panel[data-exit="fade"]:not(:popover-open) { opacity: 0; }
.qb-site-menu-panel[data-exit="scale"]:not(:popover-open) { transform: scale(0.94); opacity: 0; }
.qb-site-menu-panel[data-exit="circle"]:not(:popover-open) { clip-path: circle(0% at var(--qb-nav-ox) var(--qb-nav-oy)); }
.qb-site-menu-panel:is([data-enter="circle"], [data-exit="circle"]):popover-open { clip-path: circle(150% at var(--qb-nav-ox) var(--qb-nav-oy)); }
@starting-style {
  .qb-site-menu-panel[data-enter="slide"]:popover-open { transform: translate(calc(var(--qb-nav-dx) * 100%), calc(var(--qb-nav-dy) * 100%)); }
  .qb-site-menu-panel[data-enter="fade"]:popover-open { opacity: 0; }
  .qb-site-menu-panel[data-enter="scale"]:popover-open { transform: scale(0.94); opacity: 0; }
  .qb-site-menu-panel[data-enter="circle"]:popover-open { clip-path: circle(0% at var(--qb-nav-ox) var(--qb-nav-oy)); }
}
@media (prefers-reduced-motion: reduce) {
  .qb-site-menu-panel[data-exit]:not(:popover-open) { transform: none; clip-path: none; opacity: 0; }
  .qb-site-menu-panel[data-enter]:popover-open { clip-path: none; }
  @starting-style { .qb-site-menu-panel[data-enter]:popover-open { transform: none; clip-path: none; opacity: 0; } }
}

.qb-site-menu-top { display: flex; align-items: center; justify-content: space-between; gap: var(--qb-gap-sm); min-height: 3rem; }
.qb-site-menu-top > .qb-site-icon { margin-inline-start: auto; }
/* With a surface the content scrolls instead of the panel, so the painted layers stay put. */
.qb-site-menu-body { display: contents; }
.qb-site-menu-panel[data-surface-host] { padding: 0; overflow: hidden; }
.qb-site-menu-panel[data-surface-host] > .qb-site-menu-body { display: flex; flex-direction: column; gap: inherit; flex: 1; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; padding: var(--qb-menu-pad); }
.qb-site-menu-body > nav { flex: 1 0 auto; }
.qb-site-menu-body > .qb-site-cta { align-self: flex-start; flex-shrink: 0; }
.qb-site-menu-foot { flex-shrink: 0; }
.qb-site-menu-foot:empty { display: none; }
.qb-site-panel-list, .qb-site-panel-list ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.15em; }
.qb-site-panel-list a, .qb-site-panel-list summary { display: flex; padding: 0.55em 0; color: inherit; text-decoration: none; font-weight: 500; font-size: var(--qb-step-1); cursor: pointer; }
.qb-site-panel-list a:hover, .qb-site-panel-list summary:hover { color: var(--qb-primary); }
.qb-site-panel-list ul { padding: 0 0 var(--qb-gap-xs) var(--qb-gap-sm); border-inline-start: var(--qb-border-width) solid var(--qb-border); margin-inline-start: 0.1em; }
.qb-site-panel-list ul a { font-size: var(--qb-step-0); padding: 0.35em 0; font-weight: 400; }
.qb-site-panel-list > li[data-break] { border-top: 1px solid color-mix(in oklab, currentColor 50%, transparent); margin-top: var(--qb-gap-xs); padding-top: var(--qb-gap-xs); }
.qb-site-menu-panel[data-active] .qb-site-panel-list > li > a, .qb-site-menu-panel[data-active] .qb-site-panel-list > li > details > summary { padding-inline: 0.75em; margin-inline: -0.75em; border-radius: var(--qb-radius-full); }
.qb-site-menu-panel[data-active="pill"] .qb-site-panel-list > li > a[aria-current],
.qb-site-menu-panel[data-active="pill"] .qb-site-panel-list > li > details > summary[aria-current] { background: color-mix(in oklab, var(--qb-primary) 30%, transparent); }
.qb-site-menu-panel[data-active="underline"] .qb-site-panel-list > li > a[aria-current],
.qb-site-menu-panel[data-active="underline"] .qb-site-panel-list > li > details > summary[aria-current] { text-decoration: underline 2px; text-underline-offset: 0.35em; }
@media (prefers-reduced-motion: no-preference) {
  .qb-site-menu-panel[data-stagger]:popover-open .qb-site-panel-list > li { animation: qb-nav-stagger 0.4s cubic-bezier(0.34, 1.3, 0.64, 1) both; animation-delay: calc(var(--i, 0) * 60ms + 100ms); }
  .qb-site-menu-panel[data-stagger] { overflow-x: hidden; }
}
@keyframes qb-nav-stagger { from { opacity: 0; translate: calc(var(--qb-nav-dx) * -50px) 0; } }
.qb-site-menu-panel[data-menu="fullscreen"] > .qb-site-menu-body > nav { display: grid; align-content: center; }
.qb-site-menu-panel[data-menu="fullscreen"] .qb-site-panel-list > li > a,
.qb-site-menu-panel[data-menu="fullscreen"] .qb-site-panel-list > li > details > summary { font-family: var(--qb-font-display, inherit); font-weight: var(--qb-font-display-weight, 600); text-transform: var(--qb-font-display-case, none); letter-spacing: var(--qb-font-display-tracking, 0); font-size: clamp(2.25rem, 7vw, 5rem); line-height: 1.02; color: var(--qb-heading); padding: 0.1em 0; }
.qb-site-menu-panel[data-menu="fullscreen"] .qb-site-panel-list > li > a:hover,
.qb-site-menu-panel[data-menu="fullscreen"] .qb-site-panel-list > li > details > summary:hover { color: var(--qb-primary); }
.qb-site-menu-panel[data-menu="fullscreen"] .qb-site-panel-list ul a { font-size: var(--qb-step-1); }
.qb-site-menu-panel[data-menu="fullscreen"]:popover-open .qb-site-panel-list > li { animation: qb-nav-item var(--qb-nav-in, 380ms) var(--qb-ease) both; animation-delay: calc(var(--i, 0) * 45ms + 90ms); }
@keyframes qb-nav-item { from { opacity: 0; translate: 0 0.6em; } }
@media (prefers-reduced-motion: reduce) { .qb-site-menu-panel[data-menu="fullscreen"]:popover-open .qb-site-panel-list > li { animation: none; } }

/* sidebar: a fixed rail on large screens, the content shifts beside it */
${headerRailCss()}
.qb-site-footer-grid { display: grid; gap: var(--qb-gap-lg); grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); }
.qb-site-footer-brand { display: grid; gap: var(--qb-gap-xs); align-content: start; }
.qb-site-footer-brand p { margin: 0; max-width: 36ch; }
.qb-site-footer-title { ${typeStep("0")} margin: 0 0 var(--qb-gap-xs); color: var(--qb-heading); }
.qb-site-footer ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35em; }
.qb-site-footer a { color: inherit; text-decoration: none; }
.qb-site-footer .qb-muted { color: var(--qb-text-muted); }
.qb-site-footer a:hover { color: var(--qb-primary); }
.qb-site-footer address { font-style: normal; display: grid; gap: 0.5em; align-content: start; }
.qb-site-footer address > * { display: inline-flex; align-items: center; gap: 0.5em; }
.qb-site-legal { margin: var(--qb-gap-lg) 0 0; padding-top: var(--qb-gap-md); border-top: var(--qb-border-width) solid var(--qb-border); }
/* ---- commerce (product detail, cart) ------------------------------------ */
.qb-site-icon { position: relative; }
.qb-cart-count {
  position: absolute; top: -0.15em; right: -0.25em; min-width: 1.15rem; height: 1.15rem; padding: 0 0.3em;
  display: inline-grid; place-items: center; border-radius: var(--qb-radius-full);
  background: var(--qb-primary); color: var(--qb-on-primary); font-size: 0.7rem; font-weight: 700; line-height: 1;
}
.qb-products-empty { margin: 0; }
.qb-products-search { display: flex; align-items: center; gap: 0.5em; max-width: 40rem; margin-bottom: var(--qb-gap-md); padding: 0.3em 0.3em 0.3em 0.9em; border: var(--qb-border-width) solid var(--qb-border); border-radius: var(--qb-radius-full); background: var(--qb-background); }
.qb-products-search:focus-within { border-color: var(--qb-primary); }
.qb-products-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; padding: 0.35em 0; }
.qb-products-search .qb-button { flex: none; }
.qb-pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--qb-gap-xs) var(--qb-gap-md); margin-top: var(--qb-gap-lg); }
.qb-pagination-range { margin: 0; ${typeStep("-1")} }
.qb-pagination ul { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem; list-style: none; margin: 0; padding: 0; }
.qb-pagination a { display: inline-flex; align-items: center; justify-content: center; gap: 0.3em; min-width: 2.5rem; height: 2.5rem; padding: 0 0.6em; border-radius: var(--qb-radius-md); color: inherit; text-decoration: none; font-variant-numeric: tabular-nums; }
@media (hover: hover) { .qb-pagination a:not([aria-current]):hover { background: var(--qb-surface); } }
.qb-pagination a[aria-current="page"] { background: var(--qb-primary); color: var(--qb-on-primary); font-weight: 600; }
.qb-pagination-gap { min-width: 1.5rem; text-align: center; opacity: 0.6; }
@media (max-width: 640px) {
  .qb-pagination { justify-content: center; }
  .qb-pagination-range { width: 100%; text-align: center; }
  .qb-pagination-step span { display: none; }
}

/* ---- site tree --------------------------------------------------------- */
.qb-site-tree-group { display: flex; flex-direction: column; gap: 0.75em; }
.qb-site-tree { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.35em; }
.qb-site-tree[data-depth] + .qb-site-tree, .qb-site-tree .qb-site-tree { margin-top: 0.35em; padding-left: 1em; border-left: 1px solid color-mix(in oklab, var(--qb-text) 15%, transparent); }
.qb-site-tree a { color: inherit; text-decoration: none; }
.qb-site-tree a:hover { color: var(--qb-primary); text-decoration: underline; text-underline-offset: 0.2em; }
.qb-site-tree[data-depth="0"] > li > a { font-weight: 600; }

/* ---- collection header ------------------------------------------------- */
.qb-collection-header { display: flex; flex-direction: column; gap: var(--qb-gap-xs); }
.qb-collection-header[data-align="center"] { align-items: center; text-align: center; }
.qb-crumbs ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.35em; ${typeStep("-1")} color: var(--qb-text-muted); }
.qb-crumbs li + li::before { content: "/"; margin-right: 0.35em; opacity: 0.5; }
.qb-crumbs a { color: inherit; text-decoration: none; }
.qb-crumbs a:hover { color: var(--qb-link); text-decoration: underline; text-underline-offset: 0.2em; }
.qb-collection-title { margin: 0; ${typeStep("5")} }
.qb-collection-count { margin: 0; }
.qb-collection-intro { margin: 0; max-width: 60ch; color: var(--qb-text-muted); }
.qb-chips { list-style: none; margin: var(--qb-gap-xs) 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.5em; }
.qb-chip { display: inline-block; padding: 0.4em 0.9em; border: var(--qb-border-width, 1px) solid var(--qb-border); border-radius: var(--qb-radius); background: var(--qb-surface); color: var(--qb-on-surface, var(--qb-text)); text-decoration: none; font-size: var(--qb-step-n1); font-weight: 500; transition: background var(--qb-duration, 200ms), border-color var(--qb-duration, 200ms); }
.qb-chip:hover { border-color: var(--qb-primary); background: color-mix(in oklab, var(--qb-primary) 8%, var(--qb-surface)); }
.qb-pdp { display: grid; gap: var(--qb-gap-xl); align-items: start; }
@media (min-width: 900px) {
  .qb-pdp { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
  .qb-pdp[data-gallery="end"] > .qb-pdp-gallery { order: 2; }
  .qb-pdp-info { position: sticky; top: var(--qb-gap-lg); }
}
.qb-pdp-gallery { display: grid; gap: var(--qb-gap-xs); }
.qb-pdp-main { display: block; width: 100%; aspect-ratio: var(--qb-media-aspect, 1/1); object-fit: contain; background: var(--qb-surface); border-radius: var(--qb-radius-lg); }
.qb-pdp-thumbs { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr)); gap: var(--qb-gap-xs); }
.qb-pdp-thumbs img { display: block; width: 100%; aspect-ratio: 1; object-fit: contain; padding: 6%; border-radius: var(--qb-radius-md); background: var(--qb-surface); }
.qb-pdp-info { display: flex; flex-direction: column; align-items: flex-start; gap: var(--qb-gap-sm); }
.qb-pdp-info > .qb-eyebrow { margin: 0; }
.qb-pdp-title { ${typeStep("4")} }
.qb-pdp-info > .qb-price { margin: 0; }
.qb-pdp-info > .qb-button { width: 100%; }
.qb-pdp-notes { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5em; }
.qb-pdp-notes li { display: flex; align-items: center; gap: 0.6em; }
.qb-pdp-notes svg { color: var(--qb-primary); flex: none; }
.qb-pdp-description { padding-top: var(--qb-gap-sm); border-top: var(--qb-border-width) solid var(--qb-border); width: 100%; }
.qb-pdp-description p { white-space: pre-line; }
.qb-buybox { display: grid; gap: var(--qb-gap-sm); width: 100%; }
.qb-buybox .qb-field { grid-column: auto; }
.qb-buybox-row { display: flex; gap: var(--qb-gap-xs); flex-wrap: wrap; }
.qb-buybox-row > .qb-button { flex: 1 1 12rem; }
.qb-buybox-status { margin: 0; min-height: 1.5em; margin-bottom: calc(-1 * var(--qb-gap-sm)); font-size: var(--qb-step-n1); }
.qb-buybox-status a { color: var(--qb-link); }
.qb-qty {
  display: inline-flex; align-items: stretch; border: var(--qb-border-width, 1px) solid var(--qb-border);
  border-radius: var(--qb-btn-radius, var(--qb-radius-md)); overflow: hidden; background: var(--qb-background);
}
.qb-qty button { all: unset; cursor: pointer; padding: 0 0.85em; display: grid; place-items: center; font-size: 1.1em; }
.qb-qty button:disabled { opacity: 0.35; cursor: default; }
.qb-qty button:hover:not(:disabled) { color: var(--qb-primary); }
.qb-qty input { width: 2.75em; border: 0; text-align: center; font: inherit; color: inherit; background: transparent; -moz-appearance: textfield; }
.qb-qty input::-webkit-inner-spin-button, .qb-qty input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.qb-qty[data-size="sm"] { font-size: var(--qb-step-n1); }
.qb-qty[data-size="sm"] input { padding-block: 0.45em; }
.qb-cart { display: grid; gap: var(--qb-gap-lg); align-items: start; }
@media (min-width: 900px) { .qb-cart { grid-template-columns: minmax(0, 2fr) minmax(16rem, 1fr); } }
.qb-cart-lines { list-style: none; margin: 0; padding: 0; border-top: var(--qb-border-width) solid var(--qb-border); }
.qb-cart-line {
  display: grid; grid-template-columns: 4.5rem minmax(0, 1fr) auto; grid-template-areas: "img info total" "img qty remove";
  gap: var(--qb-gap-2xs) var(--qb-gap-sm); align-items: center; padding: var(--qb-gap-sm) 0; border-bottom: var(--qb-border-width) solid var(--qb-border);
}
.qb-cart-line > img, .qb-cart-line > .qb-media-placeholder { grid-area: img; width: 4.5rem; aspect-ratio: 1; object-fit: contain; background: var(--qb-surface); border-radius: var(--qb-radius-md); align-self: start; }
.qb-cart-line-info { grid-area: info; display: flex; flex-direction: column; gap: 0.15em; min-width: 0; }
.qb-cart-line-info a { color: var(--qb-heading); font-weight: 600; text-decoration: none; }
.qb-cart-line-info a:hover { color: var(--qb-primary); }
.qb-cart-line > .qb-qty { grid-area: qty; justify-self: start; }
.qb-cart-line-total { grid-area: total; text-align: end; color: var(--qb-heading); }
.qb-cart-remove { all: unset; grid-area: remove; justify-self: end; cursor: pointer; font-size: var(--qb-step-n1); color: var(--qb-text-muted); text-decoration: underline; }
.qb-cart-remove:hover { color: var(--qb-danger, #b91c1c); }
.qb-cart-summary {
  display: flex; flex-direction: column; gap: var(--qb-gap-sm); padding: var(--qb-gap-md); background: var(--qb-surface);
  color: var(--qb-on-surface); border-radius: var(--qb-radius-lg);
}
@media (min-width: 900px) { .qb-cart-summary { position: sticky; top: var(--qb-gap-lg); } }
.qb-cart-summary > * { margin: 0; }
.qb-cart-summary > .qb-button { width: 100%; }
.qb-cart-summary > a { color: var(--qb-link); text-align: center; }
.qb-cart-subtotal { display: flex; justify-content: space-between; align-items: baseline; ${typeStep("1")} }
.qb-cart-subtotal strong { color: var(--qb-heading); }
.qb-cart-error { color: var(--qb-danger, #b91c1c); ${typeStep("-1")} }
.qb-cart-discount { display: flex; gap: var(--qb-gap-2xs); }
.qb-cart-discount .qb-input { flex: 1; min-width: 0; text-transform: uppercase; }
.qb-cart-subtotal[data-kind="discount"] { font-size: var(--qb-step-0); color: var(--qb-success, #15803d); }
.qb-cart-subtotal[data-kind="discount"] strong { color: inherit; }
.qb-cart-subtotal[data-kind="discount"] code { font-family: inherit; font-weight: 600; }
.qb-cart-empty { display: flex; flex-direction: column; align-items: center; gap: var(--qb-gap-sm); text-align: center; padding: var(--qb-gap-xl) 0; }

/* account */
.qb-account { display: grid; gap: var(--qb-gap-md); max-width: 44rem; min-height: 12rem; }
.qb-account[data-mode="signIn"], .qb-account[data-mode="signUp"] { max-width: 28rem; }
.qb-account-tabs { display: flex; gap: var(--qb-gap-xs); border-bottom: 1px solid var(--qb-border); }
.qb-account-tabs button { appearance: none; background: none; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; padding: 0.6em 0.2em; font: inherit; font-weight: 600; color: var(--qb-text-muted); cursor: pointer; }
.qb-account-tabs button[aria-selected="true"] { color: var(--qb-heading); border-bottom-color: var(--qb-accent); }
.qb-account-form { display: grid; gap: var(--qb-gap-sm); }
.qb-account-form .qb-field { grid-column: auto; }
.qb-account-error { margin: 0; color: var(--qb-danger, #b91c1c); ${typeStep("-1")} }
.qb-account-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--qb-gap-sm); padding-bottom: var(--qb-gap-sm); border-bottom: 1px solid var(--qb-border); }
.qb-account-head p { margin: 0; }
.qb-account-actions { display: flex; flex-wrap: wrap; gap: var(--qb-gap-xs); }
.qb-account-orders { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--qb-gap-xs); }
.qb-account-order { padding: var(--qb-gap-sm); border: 1px solid var(--qb-border); border-radius: var(--qb-radius-md); background: var(--qb-surface); }
.qb-account-order p { margin: 0.4em 0 0; }
.qb-account-order-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.4em var(--qb-gap-sm); }
.qb-account-order-total { margin-left: auto; }
.qb-account-status { font-size: var(--qb-step-n1); font-weight: 600; padding: 0.1em 0.6em; border-radius: 999px; background: var(--qb-border); }

/* ---- actions: triggers, toasts, social links, back to top ---------------- */
${waitingActions.map((a) => `:root:not([data-qb-actions~="${a}"], [data-qb-canvas]) [data-qb-action="${a}"]`).join(",\n")} { display: none !important; }
${waitingActions.map((a) => `:root[data-qb-canvas]:not([data-qb-actions~="${a}"]) [data-qb-action="${a}"]`).join(",\n")} { opacity: 0.55; outline: 1px dashed currentColor; outline-offset: 3px; }
/* Without scripts only the actions that are also a place to go keep working. */
@media (scripting: none) { [data-qb-action]:not([data-qb-action="scroll-top"], [data-qb-action="back"]) { display: none !important; } }
a[data-qb-action] { cursor: pointer; }
.qb-toasts {
  position: fixed; z-index: 80; inset: auto; margin: 0; padding: 0; border: 0; background: none; overflow: visible; pointer-events: none;
  width: max-content; max-width: calc(100vw - 2.5rem); bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px)); left: 50%; translate: -50% 0;
}
.qb-toasts[data-position="bottom-start"] { left: auto; inset-inline-start: 1.25rem; translate: none; }
.qb-toasts[data-position="top-center"] { bottom: auto; top: calc(1.25rem + env(safe-area-inset-top, 0px)); }
.qb-toast {
  padding: 0.7em 1.1em; border-radius: var(--qb-radius-md); background: var(--qb-text); color: var(--qb-background); font-family: var(--qb-font-body); font-size: var(--qb-step-n1);
  box-shadow: 0 10px 30px -12px color-mix(in oklab, var(--qb-text) 45%, transparent);
}
.qb-social { display: flex; flex-wrap: wrap; align-items: center; gap: var(--qb-gap-2xs) var(--qb-gap-xs); list-style: none; margin: 0; padding: 0; font-size: var(--qb-step-0); }
.qb-social[data-size="sm"] { font-size: var(--qb-step-n1); }
.qb-social[data-size="lg"] { font-size: var(--qb-step-2); }
.qb-social a { display: inline-flex; align-items: center; justify-content: center; gap: 0.5em; min-width: 2.75rem; min-height: 2.75rem; color: inherit; text-decoration: none; transition: color var(--qb-duration-fast) var(--qb-ease), opacity var(--qb-duration-fast) var(--qb-ease); }
.qb-social[data-look="icon"] { margin-inline: calc((1.25em - 2.75rem) / 2); gap: 0; }
.qb-social[data-look="icon-label"] a { justify-content: flex-start; min-width: 0; }
.qb-social[data-tone="muted"] a { color: var(--qb-text-muted); }
.qb-social[data-tone="accent"] a { color: var(--qb-link); }
.qb-social a:hover { opacity: 0.7; }
.qb-social[data-tone="muted"] a:hover { color: var(--qb-text); opacity: 1; }
.qb-social[data-gap] { column-gap: var(--qb-social-gap); }
.qb-social[data-look="tiles"] { align-items: flex-start; gap: var(--qb-gap-sm); }
.qb-social[data-look="tiles"][data-gap] { gap: var(--qb-social-gap); }
.qb-social[data-look="tiles"] a { flex-direction: column; justify-content: flex-start; min-width: 4.5rem; font-size: max(0.8125rem, var(--qb-step-n1)); text-align: center; }
.qb-social[data-look="tiles"] a:hover { opacity: 1; }
.qb-social-tile { display: grid; place-items: center; width: var(--qb-social-tile, 3rem); height: var(--qb-social-tile, 3rem); border-radius: var(--qb-radius-md); background: var(--qb-primary); color: var(--qb-on-primary); font-size: 1rem; transition: scale var(--qb-duration-fast) var(--qb-ease); }
.qb-social-tile[style] { color: #fff; }
.qb-social[data-size="sm"] .qb-social-tile { --qb-social-tile: 2.75rem; }
.qb-social[data-size="lg"] .qb-social-tile { --qb-social-tile: 3.5rem; font-size: 1.2rem; }
@media (hover: hover) and (prefers-reduced-motion: no-preference) { .qb-social[data-look="tiles"] a:hover .qb-social-tile { scale: 1.05; } }
.qb-social a:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; border-radius: var(--qb-radius-sm); }
.qb-scroll-top {
  position: fixed; z-index: 50; bottom: calc(var(--qb-top-offset, 1.25rem) + env(safe-area-inset-bottom, 0px)); inset-inline-end: var(--qb-top-offset, 1.25rem); padding: 0; width: var(--qb-top-size, 3rem); height: var(--qb-top-size, 3rem); justify-content: center;
  opacity: 0; visibility: hidden; transition: opacity var(--qb-duration-fast) var(--qb-ease), visibility var(--qb-duration-fast);
}
.qb-scroll-top[data-size="sm"] { --qb-top-size: 2.5rem; }
.qb-scroll-top[data-size="lg"] { --qb-top-size: 3.5rem; }
.qb-scroll-top[data-position="bottom-start"] { inset-inline: var(--qb-top-offset, 1.25rem) auto; }
:root:is([data-qb-scrolled], [data-qb-canvas]) .qb-scroll-top { opacity: 1; visibility: visible; }
@media (scripting: none) { .qb-scroll-top { opacity: 1; visibility: visible; } }
@media (prefers-reduced-motion: reduce) { .qb-scroll-top { transition: none; } }
/* The chat button owns its corner. */
:root:has(.qb-chat:not([data-position="left"])) .qb-scroll-top[data-position="bottom-end"], :root:has(.qb-chat[data-position="left"]) .qb-scroll-top[data-position="bottom-start"] { bottom: calc(max(5.25rem, var(--qb-top-offset, 1.25rem)) + env(safe-area-inset-bottom, 0px)); }
@media (max-width: 767px) { :root:has(.qb-chat, .qb-scroll-top) .qb-toasts:not([data-position="top-center"]) { bottom: calc(5.25rem + env(safe-area-inset-bottom, 0px)); } }
/* A section that only holds the button takes no room in the page. */
:root:not([data-qb-canvas]) .qb-section:has(> .qb-container > * > .qb-scroll-top:only-child) { display: contents; }

/* ---- consent: cookie banner, choices, gated content --------------------- */
.qb-consent {
  position: fixed; z-index: 70; inset: auto; margin: 0; padding: var(--qb-gap-md); border: 1px solid var(--qb-border); border-radius: var(--qb-radius-lg);
  max-width: none; max-height: calc(100dvh - 2rem); overflow: auto; overscroll-behavior: contain; background-color: var(--qb-background); color: var(--qb-text); font-size: var(--qb-step-n1);
  box-shadow: 0 20px 60px -20px color-mix(in oklab, var(--qb-text) 45%, transparent);
}
.qb-consent[open] { display: flex; flex-direction: column; gap: var(--qb-gap-sm); animation: qb-consent-in var(--qb-duration-base, 300ms) var(--qb-ease, ease) both; }
@keyframes qb-consent-in { from { opacity: 0; translate: 0 0.75rem; } }
@media (prefers-reduced-motion: reduce) { .qb-consent[open] { animation: none; } }
.qb-consent::backdrop { background: rgb(0 0 0 / 0.5); }
.qb-consent-title { ${typeStep("1")} }
.qb-consent-copy { display: grid; gap: var(--qb-gap-2xs); }
.qb-consent-copy p { margin: 0; }
.qb-consent-copy a { color: var(--qb-link); }
.qb-consent-actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--qb-gap-xs); }
.qb-consent-actions .qb-button { min-width: 0; min-height: 2.75rem; padding-inline: 0.75rem; white-space: normal; }
.qb-consent-actions .qb-button:last-child { grid-column: 1 / -1; }
.qb-consent[data-style="card"] { width: min(26rem, calc(100vw - 2rem)); bottom: calc(1rem + env(safe-area-inset-bottom, 0px)); inset-inline-start: 1rem; }
.qb-consent[data-style="card"][data-position="bottom-end"] { inset-inline: auto 1rem; }
.qb-consent[data-style="card"]:is([data-position="bottom"], [data-position="top"]) { inset-inline: 0; margin-inline: auto; }
.qb-consent[data-style="bar"] { inset-inline: 0; bottom: 0; width: 100%; border-width: 1px 0 0; border-radius: 0; padding-bottom: calc(var(--qb-gap-md) + env(safe-area-inset-bottom, 0px)); }
.qb-consent[data-position="top"]:not([data-style="modal"]) { bottom: auto; top: calc(1rem + env(safe-area-inset-top, 0px)); }
.qb-consent[data-style="bar"][data-position="top"] { top: 0; border-width: 0 0 1px; padding-block: calc(var(--qb-gap-md) + env(safe-area-inset-top, 0px)) var(--qb-gap-md); }
@media (min-width: 1024px) {
  .qb-consent[data-style="bar"][open] { flex-direction: row; align-items: center; justify-content: space-between; gap: var(--qb-gap-lg); padding-inline: var(--qb-gap-lg); }
  .qb-consent[data-style="bar"] .qb-consent-copy { max-width: 80ch; }
  .qb-consent[data-style="bar"] .qb-consent-actions { grid-template-columns: repeat(3, auto); flex-shrink: 0; }
  .qb-consent[data-style="bar"] .qb-consent-actions .qb-button { grid-column: auto; padding-inline: 1.25rem; }
}
.qb-consent[data-style="modal"] { inset: 0; margin: auto; width: min(34rem, calc(100vw - 2rem)); height: fit-content; }
.qb-consent-head { display: flex; align-items: start; justify-content: space-between; gap: var(--qb-gap-sm); }
.qb-consent-close { flex: none; display: grid; place-items: center; width: 2.75rem; height: 2.75rem; margin: -0.6rem; padding: 0; border: 0; border-radius: var(--qb-radius-full); background: none; color: inherit; font-size: 1.25rem; cursor: pointer; }
.qb-consent-list { list-style: none; margin: 0; padding: 0; }
.qb-consent-list li + li { border-top: 1px solid var(--qb-border); }
.qb-consent-list li[hidden] { display: none; }
.qb-consent-list label { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0.15rem var(--qb-gap-sm); padding-block: var(--qb-gap-xs); min-height: 2.75rem; cursor: pointer; }
.qb-consent-list label:has(:disabled) { cursor: default; }
.qb-consent-list strong { color: var(--qb-heading); }
.qb-consent-list small { grid-column: 1; font-size: inherit; color: var(--qb-text-muted); }
.qb-consent-list input {
  appearance: none; grid-area: 1 / 2 / span 2; position: relative; flex: none; margin: 0; width: 2.75rem; height: 1.5rem; border: 1px solid var(--qb-text-muted); border-radius: 999px; background: transparent; cursor: inherit;
  transition: background-color var(--qb-duration-fast) var(--qb-ease);
}
.qb-consent-list input::after { content: ""; position: absolute; inset-block: 3px; inset-inline-start: 3px; aspect-ratio: 1; border-radius: 50%; background: var(--qb-text-muted); transition: translate var(--qb-duration-fast) var(--qb-ease); }
.qb-consent-list input:checked { background: var(--qb-primary); border-color: var(--qb-primary); }
.qb-consent-list input:checked::after { translate: 1.25rem 0; background: var(--qb-on-primary); }
[dir="rtl"] .qb-consent-list input:checked::after { translate: -1.25rem 0; }
.qb-consent-list input:disabled { opacity: 0.55; }
.qb-consent :is(input, a, .qb-consent-close):focus-visible, .qb-consent-placeholder a:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .qb-consent-list input, .qb-consent-list input::after { transition: none; } }
.qb-consent-gate { position: relative; width: 100%; display: grid; background: color-mix(in oklab, var(--qb-text) 5%, transparent); }
.qb-consent-gate[data-state="ready"] > :not(.qb-consent-placeholder) { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; }
.qb-consent-gate[data-state="ready"] > .qb-consent-placeholder, .qb-consent-gate[data-state="waiting"] > :not(.qb-consent-placeholder) { display: none; }
.qb-consent-gate.qb-map-frame { height: auto; min-height: 24rem; }
.qb-consent-gate.qb-map-frame[data-size="sm"] { min-height: 16rem; }
.qb-consent-gate.qb-map-frame[data-size="lg"] { min-height: 36rem; }
.qb-consent-placeholder {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--qb-gap-xs); padding: var(--qb-gap-md); text-align: center; font-size: var(--qb-step-n1);
  border: 1px solid var(--qb-border); border-radius: inherit;
}
.qb-consent-placeholder .qb-button { min-height: 2.75rem; }
.qb-consent-placeholder p { margin: 0; max-width: 46ch; }
.qb-consent-placeholder p:first-child { ${typeStep("0")} font-weight: 600; color: var(--qb-heading); }
.qb-consent-placeholder a { display: inline-flex; align-items: center; min-height: 2.75rem; color: var(--qb-link); }
@media (scripting: none) { .qb-consent-placeholder .qb-button { display: none; } }

/* ---- tabs and long documents -------------------------------------------- */
.qb-tabs { min-width: 0; width: 100%; }
.qb-tabs, .qb-tabs-panel, .qb-tabs-panel [id] { scroll-margin-top: calc(var(--qb-header-h, 0px) + var(--qb-gap-sm)); }
.qb-tabs-panel[hidden] { display: none; }
.qb-tabs-panel + .qb-tabs-panel { margin-top: var(--qb-gap-lg); }
.qb-tabs-title { ${typeStep("3")} margin-bottom: var(--qb-gap-sm); }
.qb-tabs-panel:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 4px; }
/* Stacked and titled unless scripts run; the bar shows before the runtime does so nothing jumps. */
.qb-tabs-bar { display: none; margin-bottom: var(--qb-gap-md); }
.qb-tabs[data-live] > .qb-tabs-bar { display: block; }
.qb-tabs[data-live] > .qb-tabs-panel { margin-top: 0; }
.qb-tabs[data-live] > .qb-tabs-panel > .qb-tabs-title { display: none; }
@media screen and (scripting: enabled) {
  .qb-tabs > .qb-tabs-bar { display: block; }
  .qb-tabs > .qb-tabs-panel { margin-top: 0; }
  .qb-tabs > .qb-tabs-panel > .qb-tabs-title { display: none; }
  .qb-tabs:not([data-live]) > .qb-tabs-panel ~ .qb-tabs-panel { display: none; }
}
@media print {
  .qb-tabs > .qb-tabs-bar.qb-tabs-bar { display: none; }
  .qb-tabs > .qb-tabs-panel.qb-tabs-panel { display: block; margin-top: var(--qb-gap-lg); }
  .qb-tabs > .qb-tabs-panel.qb-tabs-panel > .qb-tabs-title { display: block; }
}
.qb-tabs-bar > [role="tablist"] { display: flex; gap: var(--qb-gap-xs); overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; justify-content: safe start; }
.qb-tabs[data-align="center"] > .qb-tabs-bar > [role="tablist"] { justify-content: safe center; }
.qb-tabs[data-align="end"] > .qb-tabs-bar > [role="tablist"] { justify-content: safe end; }
.qb-tabs-bar [role="tab"] { appearance: none; flex: none; min-height: 2.75rem; padding: 0.5em 1.1em; border: 0; background: none; font: inherit; font-weight: 600; color: var(--qb-text-muted); cursor: pointer; }
.qb-tabs-bar [role="tab"]:hover { color: var(--qb-heading); }
.qb-tabs-bar [role="tab"]:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: -2px; }
.qb-tabs[data-style="underline"] > .qb-tabs-bar > [role="tablist"] { gap: var(--qb-gap-md); box-shadow: inset 0 -1px var(--qb-border); }
.qb-tabs[data-style="underline"] > .qb-tabs-bar [role="tab"] { padding-inline: 0.2em; border-bottom: 2px solid transparent; }
.qb-tabs[data-style="underline"] > .qb-tabs-bar [role="tab"][aria-selected="true"] { color: var(--qb-heading); border-bottom-color: currentColor; }
.qb-tabs[data-style="pills"] > .qb-tabs-bar [role="tab"] { border-radius: 999px; box-shadow: inset 0 0 0 1px var(--qb-border); }
.qb-tabs[data-style="pills"] > .qb-tabs-bar [role="tab"][aria-selected="true"] { background: var(--qb-primary); color: var(--qb-on-primary); box-shadow: none; }
.qb-tabs[data-style="segmented"] > .qb-tabs-bar > [role="tablist"] { gap: 0.25rem; padding: 0.25rem; width: fit-content; max-width: 100%; border-radius: var(--qb-radius-lg); background: color-mix(in oklab, var(--qb-text) 7%, transparent); }
.qb-tabs[data-style="segmented"][data-align="center"] > .qb-tabs-bar > [role="tablist"] { margin-inline: auto; }
.qb-tabs[data-style="segmented"][data-align="end"] > .qb-tabs-bar > [role="tablist"] { margin-inline-start: auto; }
.qb-tabs[data-style="segmented"] > .qb-tabs-bar [role="tab"] { border-radius: calc(var(--qb-radius-lg) - 0.25rem); }
.qb-tabs[data-style="segmented"] > .qb-tabs-bar [role="tab"][aria-selected="true"] { background: var(--qb-background); color: var(--qb-heading); }
.qb-tabs-bar [role="tab"]:has(> svg, > .qb-glyph) { display: inline-flex; align-items: center; justify-content: center; gap: 0.5em; }
.qb-tabs-bar [role="tab"] > :is(svg, .qb-glyph) { flex: none; }
.qb-tabs-short { display: none; }
.qb-tabs[data-style="tiles"] > .qb-tabs-bar > [role="tablist"] { display: grid; }
${stepRules("cols", { base: 2, md: 3 }, (cols) => `.qb-tabs[data-style="tiles"] > .qb-tabs-bar > [role="tablist"] { grid-template-columns: repeat(${cols}, minmax(0, 1fr)); }`)}
.qb-tabs[data-style="tiles"] > .qb-tabs-bar [role="tab"] { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5em; min-width: 0; padding: var(--qb-gap-sm) var(--qb-gap-xs); border: 2px solid var(--qb-border); border-radius: var(--qb-radius-md); text-align: center; line-height: 1.3; overflow-wrap: break-word; transition: background-color var(--qb-duration-fast) var(--qb-ease), border-color var(--qb-duration-fast) var(--qb-ease), color var(--qb-duration-fast) var(--qb-ease); }
.qb-tabs[data-style="tiles"] > .qb-tabs-bar [role="tab"]:hover { border-color: color-mix(in oklab, var(--qb-primary) 50%, var(--qb-border)); }
.qb-tabs[data-style="tiles"] > .qb-tabs-bar [role="tab"][aria-selected="true"] { border-color: var(--qb-primary); background: color-mix(in oklab, var(--qb-primary) 12%, transparent); color: var(--qb-heading); }
.qb-tabs[data-style="tiles"][data-align="start"] > .qb-tabs-bar [role="tab"] { align-items: flex-start; text-align: start; }
.qb-tabs[data-style="tiles"][data-align="end"] > .qb-tabs-bar [role="tab"] { align-items: flex-end; text-align: end; }
.qb-tabs-bar > select { display: none; width: 100%; }
/* Puck takes the pointer away from everything inside a block. */
:root[data-qb-canvas] .qb-tabs-bar :is([role="tab"], select) { pointer-events: auto; }
@media (max-width: 767px) {
  .qb-tabs[data-mobile="select"] > .qb-tabs-bar > [role="tablist"] { display: none; }
  .qb-tabs-bar > select { display: block; }
  .qb-tabs-short { display: inline; }
  .qb-tabs-short + .qb-tabs-full { display: none; }
}
/* The browser defaults, which the canvas would otherwise reset. */
:where(.qb-prose) h2 { font-size: 1.5em; }
:where(.qb-prose) h3 { font-size: 1.17em; }
.qb-prose h4 { font-family: var(--qb-font-heading); color: var(--qb-heading); }
.qb-numbered { counter-reset: qb-article qb-clause; }
.qb-numbered h2 { counter-increment: qb-article; counter-set: qb-clause 0; }
.qb-numbered h2:not(:first-child) { margin-top: 1.6em; }
.qb-numbered h3 { counter-increment: qb-clause; }
.qb-numbered h2::before { content: var(--qb-article) " " counter(qb-article) ". "; }
.qb-numbered h3::before { content: counter(qb-article) "." counter(qb-clause) " "; }

/* ---- blog --------------------------------------------------------------- */
.qb-posts { display: grid; gap: var(--qb-gap-lg); }
.qb-posts .qb-card { height: auto; }
.qb-posts-featured { margin-bottom: var(--qb-gap-lg); }
.qb-post-labels { display: flex; flex-wrap: wrap; gap: var(--qb-gap-xs); }
.qb-small[data-icons] { display: flex; flex-wrap: wrap; gap: 0.25em 1em; }
.qb-small[data-icons] > span { display: inline-flex; align-items: center; gap: 0.4em; }
.qb-post-filter { margin-bottom: var(--qb-gap-md); scroll-margin-top: calc(var(--qb-header-h, 0px) + var(--qb-gap-sm)); }
.qb-post-filter ul { display: flex; flex-wrap: wrap; gap: var(--qb-gap-xs); margin: 0; padding: 0; list-style: none; }
.qb-post-filter a { display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0.25rem 1.1rem; border: var(--qb-border-width, 1px) solid var(--qb-border); border-radius: 9999px; color: inherit; font-size: var(--qb-step-n1); text-decoration: none; transition: background-color var(--qb-duration-fast), color var(--qb-duration-fast); }
.qb-post-filter a[aria-current] { border-color: var(--qb-primary); background: var(--qb-primary); color: var(--qb-on-primary); }
@media (hover: hover) { .qb-post-filter a:not([aria-current]):hover { background: var(--qb-surface); color: var(--qb-on-surface); } }
.qb-back-link { display: inline-flex; align-items: center; align-self: flex-start; gap: 0.5em; min-height: 2.75rem; color: inherit; font-size: var(--qb-step-n1); text-decoration: none; }
.qb-article-header[data-align="center"] .qb-back-link { align-self: center; }
@media (hover: hover) { .qb-back-link:hover { text-decoration: underline; text-underline-offset: 4px; } }
[dir="rtl"] .qb-back-link svg { transform: scaleX(-1); }
.qb-post-cover { border-radius: var(--qb-radius-md); }
@media (min-width: 768px) {
  .qb-posts .qb-card:not([data-no-cover]) { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: var(--qb-gap-md); align-items: center; }
  .qb-posts-featured .qb-card:not([data-no-cover]) { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
}
.qb-article-header { display: flex; flex-direction: column; gap: var(--qb-gap-md); }
.qb-article-header-text { display: flex; flex-direction: column; gap: var(--qb-gap-xs); min-width: 0; }
.qb-article-header[data-align="center"] .qb-article-header-text { align-items: center; text-align: center; }
.qb-article-cover { width: 100%; aspect-ratio: var(--qb-media-aspect, 16/9); object-fit: cover; border-radius: var(--qb-radius-lg); }
@media (min-width: 768px) {
  .qb-article-header[data-layout="split"] { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--qb-gap-lg); align-items: center; }
}
.qb-article-header[data-layout="overlay"] { display: grid; align-items: end; overflow: hidden; border-radius: var(--qb-radius-lg); }
.qb-article-header[data-layout="overlay"] > * { grid-area: 1 / 1; }
.qb-article-header[data-layout="overlay"] .qb-article-cover { height: 100%; min-height: min(60vh, 34rem); aspect-ratio: auto; border-radius: 0; }
/* The section's own background as a veil, so the text keeps its contrast on any photo. */
.qb-article-header[data-layout="overlay"] .qb-article-header-text {
  position: relative;
  padding: 7rem var(--qb-gap-md) var(--qb-gap-md);
  background: linear-gradient(to top, color-mix(in oklab, var(--qb-background) 92%, transparent) calc(100% - 7rem), transparent);
}
.qb-article-body { margin-inline: auto; }
.qb-article-body > * + * { margin-top: 1em; }
.qb-article-body > :is(h2, h3) + * { margin-top: 0.5em; }
.qb-article-body img { height: auto; border-radius: var(--qb-radius-md); }
.qb-article-body > :is(h2, h3):not(:first-child) { margin-top: 1.6em; }
.qb-article-body blockquote { padding-inline-start: 1em; border-inline-start: 3px solid var(--qb-accent); }
.qb-article-body pre { overflow-x: auto; }
.qb-article-body figcaption { margin-top: 0.5em; ${typeStep("-1")} opacity: 0.75; }
/* A post without a gallery, or without related posts, leaves no empty band behind. */
.qb-section:is([data-block="ArticleHeader"], [data-block="ArticleBody"], [data-block="ArticleGallery"], [data-block="RelatedPosts"]):has(> .qb-container:empty) { display: none; }

/* ---- nudges: toast, banner, card, modal, sheet --------------------------- */
.qb-nudge {
  position: fixed; z-index: 60; inset: auto; box-sizing: border-box; margin: 0; border: 1px solid var(--qb-border); border-radius: var(--qb-radius-lg); padding: var(--qb-gap-md); height: fit-content;
  max-width: none; max-height: calc(100dvh - 2rem - var(--qb-nudge-clear)); overflow: auto; overscroll-behavior: contain; background-color: var(--qb-background); color: var(--qb-text); font-family: var(--qb-font-body);
  box-shadow: 0 20px 60px -20px color-mix(in oklab, var(--qb-text) 45%, transparent); --qb-nudge-clear: 0px; --qb-nudge-from: 1rem;
}
.qb-nudge:focus { outline: none; }
.qb-nudge[data-edge="top"] { --qb-nudge-from: -1rem; --qb-nudge-clear: var(--qb-header-h, 0px); }
.qb-nudge[open] { animation: qb-nudge-in var(--qb-duration-base, 300ms) var(--qb-ease, ease) backwards; transition: translate 200ms var(--qb-ease, ease); }
.qb-nudge[data-dragging] { transition: none; user-select: none; }
.qb-nudge[data-leaving], .qb-nudge[data-leaving]::backdrop { animation: qb-nudge-out var(--qb-duration-fast, 200ms) var(--qb-ease, ease) forwards; }
.qb-nudge::backdrop { background: rgb(0 0 0 / 0.5); animation: qb-nudge-fade var(--qb-duration-base, 300ms) var(--qb-ease, ease) backwards; }
@keyframes qb-nudge-in { from { opacity: 0; translate: 0 var(--qb-nudge-from); } }
@keyframes qb-nudge-fade { from { opacity: 0; } }
@keyframes qb-nudge-out { to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .qb-nudge.qb-nudge, .qb-nudge.qb-nudge::backdrop { animation: none; transition: none; } }
/* Toast and card float; their side is a corner on wide screens and the middle on phones. */
.qb-nudge:is([data-form="toast"], [data-form="card"]) { inset-inline: 1rem; margin-inline: auto; bottom: calc(1rem + var(--qb-nudge-clear) + env(safe-area-inset-bottom, 0px)); }
.qb-nudge:is([data-form="toast"], [data-form="card"])[data-edge="top"] { bottom: auto; top: calc(1rem + var(--qb-nudge-clear) + env(safe-area-inset-top, 0px)); }
.qb-nudge[data-form="toast"] { width: fit-content; max-width: min(46rem, calc(100vw - 2rem)); padding: var(--qb-gap-xs) var(--qb-gap-sm); }
.qb-nudge[data-form="card"] { width: min(24rem, calc(100vw - 2rem)); }
.qb-nudge[data-form="banner"] { inset-inline: 0; bottom: 0; width: 100%; border-width: 1px 0 0; border-radius: 0; padding: var(--qb-gap-xs) var(--qb-gutter, 1rem) calc(var(--qb-gap-xs) + env(safe-area-inset-bottom, 0px)); }
.qb-nudge[data-form="banner"][data-edge="top"] { bottom: auto; top: var(--qb-nudge-clear); border-width: 0 0 1px; padding-block: calc(var(--qb-gap-xs) + env(safe-area-inset-top, 0px)) var(--qb-gap-xs); }
.qb-nudge[data-form="modal"] { inset: 0; margin: auto; width: min(34rem, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); padding: var(--qb-gap-lg) var(--qb-gap-md); }
.qb-nudge[data-form="sheet"] { inset-inline: 0; margin-inline: auto; bottom: 0; width: 100%; max-height: 85dvh; border-width: 1px 0 0; border-radius: var(--qb-radius-xl) var(--qb-radius-xl) 0 0; padding-bottom: calc(var(--qb-gap-md) + env(safe-area-inset-bottom, 0px)); --qb-nudge-from: 100%; }
.qb-nudge[data-form="sheet"][data-edge="top"] { bottom: auto; top: 0; border-width: 0 0 1px; border-radius: 0 0 var(--qb-radius-xl) var(--qb-radius-xl); padding-block: calc(var(--qb-gap-md) + env(safe-area-inset-top, 0px)) var(--qb-gap-md); --qb-nudge-from: -100%; }
@media (min-width: 768px) {
  .qb-nudge[data-form="sheet"] { width: min(36rem, 100%); border-inline-width: 1px; }
  .qb-nudge[data-side="start"]:not([data-form="modal"], [data-form="banner"]) { margin-inline: 0 auto; }
  .qb-nudge[data-side="end"]:not([data-form="modal"], [data-form="banner"]) { margin-inline: auto 0; }
}
/* The chat and back to top buttons keep their corner. */
@media (max-width: 767px) { :root:has(.qb-chat, .qb-scroll-top) .qb-nudge:is([data-form="toast"], [data-form="card"])[data-edge="bottom"] { --qb-nudge-clear: 4.25rem; } }
@media (min-width: 768px) {
  :root:has(.qb-chat:not([data-position="left"]), .qb-scroll-top[data-position="bottom-end"]) .qb-nudge:is([data-form="toast"], [data-form="card"])[data-edge="bottom"][data-side="end"],
  :root:has(.qb-chat[data-position="left"], .qb-scroll-top[data-position="bottom-start"]) .qb-nudge:is([data-form="toast"], [data-form="card"])[data-edge="bottom"][data-side="start"] { --qb-nudge-clear: 4.25rem; }
}
.qb-nudge-content { gap: var(--qb-gap-sm); align-items: flex-start; }
.qb-nudge-content .qb-button { min-height: 2.75rem; }
.qb-nudge:is([data-form="toast"], [data-form="banner"]) > .qb-nudge-content { flex-flow: row wrap; align-items: center; gap: var(--qb-gap-2xs) var(--qb-gap-sm); padding-inline-end: 2.5rem; }
.qb-nudge:is([data-form="toast"], [data-form="banner"]) > .qb-nudge-content > * { width: auto; max-width: 100%; }
.qb-nudge-close {
  position: absolute; z-index: 1; top: 0.35rem; inset-inline-end: 0.35rem; display: grid; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border: 0; border-radius: var(--qb-radius-full); background: none; color: inherit; cursor: pointer;
}
.qb-nudge:is([data-form="card"], [data-form="modal"], [data-form="sheet"]) > .qb-nudge-content > :first-child { padding-inline-end: 2rem; }
.qb-nudge-close:hover { background: color-mix(in oklab, currentColor 10%, transparent); }
.qb-nudge-close:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: -2px; }
@media (min-width: 768px) {
  .qb-nudge[data-form="banner"] > .qb-nudge-content { justify-content: center; padding-inline: 2.5rem; }
  .qb-nudge:is([data-form="toast"], [data-form="banner"]) > .qb-nudge-close { inset-block: 0; margin-block: auto; }
}
/* Swipe only: on a touch screen the button is there for screen readers and keyboards alone. */
@media (hover: none) and (pointer: coarse) {
  .qb-nudge[data-dismiss="swipe"] > .qb-nudge-close:not(:focus-visible) { opacity: 0; pointer-events: none; }
  .qb-nudge[data-dismiss="swipe"]:is([data-form="toast"], [data-form="banner"]) > .qb-nudge-content { padding-inline-end: 0; }
}
/* The editor shows every nudge open and in line, so several can be edited without covering each other. */
:root[data-qb-canvas] .qb-nudge.qb-nudge { position: relative; inset: auto; margin-block: var(--qb-gap-sm); max-height: none; animation: none; }
/* A section that only holds nudges takes no room in the page. */
:root:not([data-qb-canvas]) .qb-section:has(> .qb-container > * > .qb-nudge):not(:has(> .qb-container > * > :not(.qb-nudge, .qb-scroll-top))) { display: contents; }

/* ---- image cluster ------------------------------------------------------ */
${stepVarRegistrations("cluster-w")}
.qb-cluster { width: 100%; container-type: inline-size; }
/* --qb-cluster-u is one card width: the size asked for, or less when the cluster would not fit. */
${stepRules("cluster-w", { base: "300px" }, (w) => `.qb-cluster-stage { --qb-cluster-u: min(${w}, 100cqi / var(--qb-cluster-fit)); }`)}
.qb-cluster-stage { position: relative; height: calc(var(--qb-cluster-height) * var(--qb-cluster-u)); transform-style: preserve-3d; }
/* Without a tilt there is no perspective: cards further back are only as much smaller as their place says. */
.qb-cluster[data-tilt] { perspective: 1000px; }
.qb-cluster[data-tilt] > .qb-cluster-stage { transform: rotateX(var(--qb-tilt-x, 0deg)) rotateY(var(--qb-tilt-y, 0deg)); transition: transform var(--qb-duration-slow) ease-out; }
.qb-cluster-card {
  position: absolute; top: 0; left: 50%; width: calc(var(--qb-card-width) * var(--qb-cluster-u)); height: calc(var(--qb-card-height) * var(--qb-cluster-u));
  transform: translate3d(calc(-50% + (var(--qb-slot-x) + var(--qb-slot-side) * var(--qb-cluster-push, 0)) * var(--qb-cluster-u)), calc(var(--qb-slot-y) * var(--qb-cluster-u)), calc(var(--qb-slot-z) * var(--qb-cluster-u))) scale(var(--qb-slot-scale));
  transition: transform var(--qb-duration-slow) var(--qb-ease);
}
/* The turn is on the face and the card itself stays flat, so two turned cards never cut through each other. */
.qb-cluster-face { width: 100%; height: 100%; overflow: hidden; transform: rotateX(var(--qb-slot-rx)) rotateY(var(--qb-slot-ry)); transition: transform var(--qb-duration-slow) var(--qb-ease), translate var(--qb-duration-base) var(--qb-ease); }
.qb-cluster-face > img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; }
.qb-cluster[data-live] { cursor: pointer; }
.qb-cluster[data-live] :is(.qb-cluster-card, .qb-cluster-face) { transition-duration: 1s; transition-timing-function: cubic-bezier(0.35, 1, 0.5, 1); }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .qb-cluster[data-hover="spread"]:hover { --qb-cluster-push: 0.08; }
  .qb-cluster[data-hover="lift"] .qb-cluster-card:hover > .qb-cluster-face { translate: 0 -4%; }
}
@media (prefers-reduced-motion: reduce) { .qb-cluster :is(.qb-cluster-stage, .qb-cluster-card, .qb-cluster-face) { transition: none; } }

/* ---- install sheet: the site as an app ----------------------------------- */
.qb-install {
  position: fixed; z-index: 70; inset: auto 0 0; margin: 0 auto; padding: 0; width: 100%; max-width: 32rem; max-height: calc(100dvh - 1rem); overflow: auto; overscroll-behavior: contain;
  border: 1px solid var(--qb-border); border-width: 1px 0 0; border-radius: var(--qb-radius-xl) var(--qb-radius-xl) 0 0; background-color: var(--qb-background); color: var(--qb-text); font-size: var(--qb-step-0);
  box-shadow: 0 20px 60px -20px color-mix(in oklab, var(--qb-text) 45%, transparent);
}
.qb-install[open] { animation: qb-install-in var(--qb-duration-base, 300ms) var(--qb-ease, ease) both; }
@keyframes qb-install-in { from { opacity: 0; translate: 0 2rem; } }
.qb-install::backdrop { background: rgb(0 0 0 / 0.5); }
@media (min-width: 768px) { .qb-install { inset: 0; margin: auto; height: fit-content; border-width: 1px; border-radius: var(--qb-radius-lg); } }
.qb-install-body { display: grid; gap: var(--qb-gap-md); padding: var(--qb-gap-md) var(--qb-gap-md) calc(var(--qb-gap-md) + var(--qb-safe-bottom, 0px)); }
.qb-install p { margin: 0; }
.qb-install-head { display: grid; grid-template-columns: auto 1fr auto; gap: var(--qb-gap-sm); align-items: start; }
.qb-install-title { ${typeStep("1")} }
.qb-install-icon { display: grid; justify-items: center; gap: 0.35rem; width: 4.75rem; text-align: center; }
.qb-install-icon :is(img, span) { width: 4rem; height: 4rem; border-radius: 22.5%; object-fit: cover; box-shadow: 0 0 0 1px var(--qb-border); }
.qb-install-icon span { display: grid; place-items: center; background: var(--qb-primary); color: var(--qb-on-primary); font-size: var(--qb-step-2); }
.qb-install-icon small { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; }
.qb-install-way { display: none; }
${["prompt", "iphone", "ipad", "ios-browser", "mac", "menu", "open-safari", "open-chrome", "unsupported"].map((w) => `.qb-install[data-way="${w}"] [data-for="${w}"]`).join(", ")} { display: grid; gap: var(--qb-gap-sm); }
.qb-install-way .qb-button { width: 100%; min-height: 2.75rem; justify-content: center; }
.qb-install-steps { display: grid; gap: var(--qb-gap-sm); margin: 0; padding: 0; list-style: none; }
.qb-install-steps li { display: grid; grid-template-columns: 7rem 1fr; gap: var(--qb-gap-sm); align-items: center; }
.qb-install-art { display: grid; align-content: center; gap: 0.35rem; height: 4.5rem; padding: 0.5rem; border: 1px solid var(--qb-border); border-radius: var(--qb-radius-md); background: color-mix(in oklab, var(--qb-text) 5%, transparent); }
.qb-install-art i { display: block; height: 0.3rem; border-radius: 99px; background: color-mix(in oklab, var(--qb-text) 22%, transparent); }
.qb-install-art b { display: flex; align-items: center; color: var(--qb-primary); }
.qb-install-art svg { width: 1.35rem; height: 1.35rem; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.qb-install-art[data-art="toolbar"] { grid-template-columns: 1fr auto 1fr; align-items: center; align-content: end; }
.qb-install-art[data-art="toolbar"] b { padding: 0.3rem; border-radius: 0.6rem; box-shadow: 0 0 0 2px currentColor; }
.qb-install:is([data-way="ipad"], [data-way="ios-browser"]) .qb-install-art[data-art="toolbar"] { align-content: start; }
.qb-install-art[data-art="list"] b { justify-content: space-between; gap: 0.5rem; padding: 0.2rem 0.35rem; border-radius: 0.5rem; box-shadow: 0 0 0 2px currentColor; }
.qb-install-art[data-art="list"] b i { flex: 1; background: currentColor; opacity: 0.5; }
.qb-install-art[data-art="dialog"] { grid-template-columns: 1.9rem 1fr; align-items: center; }
.qb-install-art[data-art="dialog"] b { grid-column: 1 / -1; justify-self: end; width: 1.9rem; height: 0.75rem; border-radius: 99px; background: currentColor; }
.qb-install-art[data-art="dialog"] :is(img, i:nth-child(2)) { width: 1.9rem; height: 1.9rem; border-radius: 22.5%; }
.qb-install .qb-consent-close:focus-visible { outline: 2px solid var(--qb-focus-ring); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .qb-install[open] { animation: none; } }

/* ---- per-breakpoint values ---------------------------------------------- */
${responsivePropertyCss}
.qb-r-gutter.qb-r-gutter > .qb-container { padding-inline: var(--qb-gutter); }
${typeCss}`;
