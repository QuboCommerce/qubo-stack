import { CSS_PREFIX as p } from "./compile";

const card = `.${p}-section[data-shape="card"]`;
const gap = `margin-top: var(--${p}-frame-gap, var(--${p}-gap-sm));`;
const hiddenRanges = [
  ["mobile", "(max-width: 767px)"],
  ["tablet", "(min-width: 768px) and (max-width: 1023px)"],
  ["desktop", "(min-width: 1024px)"],
] as const;
const apart = `${card}:where(:not([data-join]))`;
/** Cards that follow each other keep a gap; a section hidden at a width does not count as a neighbour there. */
const cardGaps = [
  `${card} + ${apart} { ${gap} }`,
  ...hiddenRanges.map(([device, query]) => {
    const hidden = `[data-hide-${device}="true"]`;
    return `@media ${query} { ${card}${hidden} + ${card} { margin-top: 0; } ${card} + ${hidden} + ${apart} { ${gap} } }`;
  }),
].join("\n");

/**
 * Theme-independent CSS that consumes the variables emitted by compileTheme.
 * Shipped once per storefront (and into the Studio canvas). Block-specific
 * layout CSS lives in @qubo/blocks (blockCss); nothing here depends on a theme.
 */
export const baseCss = /* css */ `
:where([data-theme]) {
  font-family: var(--${p}-font-body);
  font-weight: var(--${p}-font-body-weight);
  letter-spacing: var(--${p}-font-body-tracking);
  line-height: var(--${p}-font-body-leading);
  font-style: var(--${p}-font-body-style, normal);
  font-size: var(--${p}-step-0);
  -webkit-font-smoothing: antialiased;
}
:where([data-theme]) *, :where([data-theme]) *::before, :where([data-theme]) *::after {
  border-color: var(--${p}-border);
  box-sizing: border-box;
}

/* The line height of a block's type step. Not inherited: it belongs to the element that carries the size. */
@property --${p}-type-leading { syntax: "*"; inherits: false; }

/* ---- typography roles -------------------------------------------------- */
.${p}-font-display, .${p}-font-heading, .${p}-font-body, .${p}-font-accent, .${p}-font-mono {
  font-family: var(--${p}-font-role);
  font-weight: var(--${p}-font-role-weight);
  letter-spacing: var(--${p}-font-role-tracking);
  line-height: var(--${p}-type-leading, var(--${p}-font-role-leading));
  text-transform: var(--${p}-font-role-case);
  font-style: var(--${p}-font-role-style, inherit);
}
${["display", "heading", "body", "accent", "mono"]
  .map(
    (r) => `.${p}-font-${r} {
  --${p}-font-role: var(--${p}-font-${r});
  --${p}-font-role-weight: var(--${p}-font-${r}-weight);
  --${p}-font-role-tracking: var(--${p}-font-${r}-tracking);
  --${p}-font-role-leading: var(--${p}-font-${r}-leading);
  --${p}-font-role-case: var(--${p}-font-${r}-case);
  --${p}-font-role-style: var(--${p}-font-${r}-style);
}`,
  )
  .join("\n")}
.${p}-heading { color: var(--${p}-heading); text-wrap: balance; margin: 0; }
.${p}-muted { color: var(--${p}-text-muted); }
.${p}-accent-text { color: var(--${p}-accent-text); }
.${p}-prose { max-width: 70ch; text-wrap: pretty; }
.${p}-prose > * + * { margin-top: 0.9em; }
.${p}-prose a, a.${p}-link { color: var(--${p}-link); text-underline-offset: 0.2em; }
.${p}-prose h2, .${p}-prose h3 { font-family: var(--${p}-font-heading); color: var(--${p}-heading); }
.${p}-prose ul { list-style: disc; padding-left: 1.25em; }
.${p}-prose ol { list-style: decimal; padding-left: 1.25em; }

/* ---- surfaces ---------------------------------------------------------- */
.${p}-surface {
  background-color: var(--${p}-surface);
  color: var(--${p}-on-surface);
  border-radius: var(--${p}-radius-lg);
}
.${p}-bordered { border: var(--${p}-border-width) solid var(--${p}-border); }

/* ---- buttons ----------------------------------------------------------- */
.${p}-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.5em;
  padding: var(--${p}-btn-py) var(--${p}-btn-px);
  border-radius: var(--${p}-btn-radius);
  border: var(--${p}-btn-border-width) solid var(--${p}-btn-border, transparent);
  box-shadow: var(--${p}-btn-shadow);
  font-family: var(--${p}-btn-font);
  font-weight: var(--${p}-btn-weight);
  text-transform: var(--${p}-btn-case);
  letter-spacing: var(--${p}-btn-tracking);
  font-size: var(--${p}-step-0);
  line-height: 1.2;
  min-height: var(--${p}-btn-min-h, auto);
  text-decoration: none;
  cursor: pointer;
  background: var(--${p}-btn-bg, var(--${p}-primary));
  color: var(--${p}-btn-fg, var(--${p}-on-primary));
  transition: transform var(--${p}-duration-fast) var(--${p}-ease),
    filter var(--${p}-duration-fast) var(--${p}-ease),
    box-shadow var(--${p}-duration-fast) var(--${p}-ease),
    background-color var(--${p}-duration-fast) var(--${p}-ease);
}
.${p}-button:hover {
  transform: var(--${p}-btn-hover-transform);
  filter: var(--${p}-btn-hover-filter);
  box-shadow: var(--${p}-btn-hover-shadow);
}
.${p}-button:focus-visible { outline: 2px solid var(--${p}-focus-ring); outline-offset: 2px; }
.${p}-button[data-emphasis="primary"] { --${p}-btn-bg: var(--${p}-primary); --${p}-btn-fg: var(--${p}-on-primary); --${p}-btn-border: var(--${p}-primary); }
.${p}-button[data-emphasis="secondary"] { --${p}-btn-bg: var(--${p}-secondary); --${p}-btn-fg: var(--${p}-on-secondary); --${p}-btn-border: var(--${p}-secondary); }
.${p}-button[data-emphasis="outline"] { --${p}-btn-bg: transparent; --${p}-btn-fg: var(--${p}-text); --${p}-btn-border: currentColor; border-width: max(1px, var(--${p}-btn-border-width)); }
.${p}-button[data-emphasis="ghost"] { --${p}-btn-bg: transparent; --${p}-btn-fg: var(--${p}-text); box-shadow: none; }
.${p}-button[data-emphasis="link"] { --${p}-btn-bg: transparent; --${p}-btn-fg: var(--${p}-link); padding-inline: 0; box-shadow: none; text-decoration: underline; text-underline-offset: 0.25em; }
.${p}-button[data-emphasis="soft"] { --${p}-btn-bg: oklch(from var(--${p}-primary) l c h / var(--${p}-btn-soft, 0.18)); --${p}-btn-fg: var(--${p}-text); box-shadow: none; }
.${p}-button[data-emphasis="soft"]:hover { --${p}-btn-bg: oklch(from var(--${p}-primary) l c h / calc(var(--${p}-btn-soft, 0.18) + 0.1)); }
.${p}-button { text-shadow: var(--${p}-btn-text-shadow, inherit); }
.${p}-button:where(:not([data-emphasis="soft"], [data-emphasis="ghost"], [data-emphasis="link"])) { border-color: var(--${p}-btn-line, var(--${p}-btn-border, transparent)); }
.${p}-button:where([data-emphasis="primary"], :not([data-emphasis])) {
  --${p}-btn-fill: var(--${p}-btn-gradient, var(--${p}-btn-bg, var(--${p}-primary)));
  background: var(--${p}-btn-fill) border-box;
}
/*
 * Shine: a cone of light under a plate that leaves the edge free. The light is a square three
 * button heights wide; its centre slides from one end of the button to the other while it turns.
 * Paint containment clips it to the button's corners and gives the two layers their own stack.
 */
.${p}-button:where([data-emphasis="primary"], [data-emphasis="secondary"], :not([data-emphasis])) { contain: var(--${p}-btn-shine-contain, none); }
.${p}-button:where([data-emphasis="primary"], [data-emphasis="secondary"], :not([data-emphasis]))::before {
  content: var(--${p}-btn-shine, none);
  position: absolute; z-index: -2; top: -100%; left: 0; height: 300%; aspect-ratio: 1; translate: -33.333% 0;
  background: conic-gradient(from 225deg, transparent, var(--${p}-btn-shine-color, transparent) 90deg, transparent 90deg);
  filter: blur(2px); pointer-events: none;
  animation:
    ${p}-shine-slide var(--${p}-btn-shine-duration, 0ms) ease-in-out infinite alternate,
    ${p}-shine-turn calc(var(--${p}-btn-shine-duration, 0ms) * 2) linear infinite;
}
.${p}-button:where([data-emphasis="primary"], [data-emphasis="secondary"], :not([data-emphasis]))::after {
  content: var(--${p}-btn-shine, none);
  position: absolute; z-index: -1; inset: 0; padding: var(--${p}-btn-shine-size, 0); border-radius: inherit; pointer-events: none;
  background: var(--${p}-btn-fill, var(--${p}-btn-bg)) content-box;
  box-shadow: inset 0 -8px 10px color-mix(in srgb, var(--${p}-btn-shine-color, transparent) 12%, transparent);
  transition: box-shadow var(--${p}-duration-base) var(--${p}-ease);
}
.${p}-button:hover::after { box-shadow: inset 0 -6px 10px color-mix(in srgb, var(--${p}-btn-shine-color, transparent) 25%, transparent); }
.${p}-button:active::after { box-shadow: inset 0 -10px 10px color-mix(in srgb, var(--${p}-btn-shine-color, transparent) 25%, transparent); }
@keyframes ${p}-shine-slide { to { left: 100%; translate: -66.667% 0; } }
@keyframes ${p}-shine-turn { 15%, 35% { rotate: 90deg; } 65%, 85% { rotate: 270deg; } 100% { rotate: 360deg; } }

/* ---- section chrome ---------------------------------------------------- */
.${p}-section {
  position: relative;
  padding-top: var(--${p}-section-pt, var(--${p}-gap-xl));
  padding-bottom: var(--${p}-section-pb, var(--${p}-gap-xl));
  isolation: isolate;
}
.${p}-container {
  width: 100%;
  margin-inline: auto;
  padding-inline: var(--${p}-gap-sm);
  max-width: var(--${p}-container, 72rem);
}
.${p}-section[data-width="narrow"] { --${p}-container: 44rem; }
.${p}-section[data-width="content"] { --${p}-container: 72rem; }
.${p}-section[data-width="wide"] { --${p}-container: 88rem; }
.${p}-section[data-width="full"] { --${p}-container: none; }
.${p}-section[data-width="full"]:where(:not([data-inset])) > .${p}-container { padding-inline: 0; }
.${p}-section-bg { position: absolute; inset: 0; z-index: -1; overflow: hidden; }
.${p}-section-bg > img, .${p}-section-bg > video { width: 100%; height: 100%; object-fit: cover; }
.${p}-section-gradient { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
.${p}-section-art { position: absolute; pointer-events: none; z-index: -1; }
/* One element per layer, each a direct child of the painted box: a wrapper would cut the blend modes off from its background. */
.${p}-surface-layer { position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none; }
:where([data-surface-host]) { position: relative; isolation: isolate; }
/* On the page canvas the layer itself is pinned: fixed backgrounds do not work on iOS. */
[data-frame] > .${p}-surface-layer[data-attach="viewport"] { position: fixed; background-attachment: scroll; }
@keyframes ${p}-float { 50% { transform: translateY(-4%) rotate(1.5deg); } }
@keyframes ${p}-spin { to { rotate: 360deg; } }
@keyframes ${p}-parallax { from { transform: translateY(18%); } to { transform: translateY(-18%); } }
[data-art-motion="float"] { animation: ${p}-float calc(var(--${p}-duration-slow) * 12) ease-in-out infinite; }
[data-art-motion="spin"] { animation: ${p}-spin 60s linear infinite; }
@supports (animation-timeline: view()) {
  [data-art-motion="parallax"] { animation: ${p}-parallax linear both; animation-timeline: view(); }
}
.${p}-edge { position: absolute; left: 0; width: 100%; height: var(--${p}-edge-height, 48px); color: var(--${p}-background); pointer-events: none; }
.${p}-edge[data-edge-side="top"] { bottom: calc(100% - 1px); transform: scaleY(-1); }
.${p}-edge[data-edge-side="bottom"] { top: calc(100% - 1px); }
.${p}-section[data-edges] { z-index: 1; }
.${p}-section[data-scheme]:where(:not([data-shape="bare"])), .${p}-section:has(> .${p}-edge) { background-color: var(--${p}-background); }
@media (max-width: 767px) { [data-hide-mobile="true"] { display: none !important; } }
@media (min-width: 768px) and (max-width: 1023px) { [data-hide-tablet="true"] { display: none !important; } }
@media (min-width: 1024px) { [data-hide-desktop="true"] { display: none !important; } }
/* The installed app or the browser around it. The Studio is always a browser, so there both stay visible. */
@media (display-mode: standalone), (display-mode: minimal-ui) { :root:not([data-${p}-canvas]) [data-hide-standalone="true"] { display: none !important; } }
@media not all and (display-mode: standalone) { @media not all and (display-mode: minimal-ui) { :root:not([data-${p}-canvas], [data-${p}-display="standalone"]) [data-hide-browser="true"] { display: none !important; } } }
/* Set by a script before first paint, for older iPhones that do not answer the media query. */
:root[data-${p}-display="standalone"] [data-hide-standalone="true"] { display: none !important; }

/* ---- page frame: sections as cards on a canvas. The var() fallbacks repeat the defaults of FrameSchema. */
/* With viewport-fit=cover the page reaches under the notch; the padding keeps its content where it was. */
/* Under an overlay header the first section comes first in the flow: flow-root keeps its top margin on the canvas instead of pushing the canvas down. */
:where([data-frame]) { display: flow-root; padding-inline: var(--${p}-safe-left, 0px) var(--${p}-safe-right, 0px); }
/* No header or footer to do it: an app screen keeps its own content clear of the notch and the home indicator. */
[data-page-kind="app"] { box-sizing: border-box; padding-block: var(--${p}-safe-top, 0px) var(--${p}-safe-bottom, 0px); }
.${p}-section[data-shape="card"] {
  margin-inline: var(--${p}-frame-gutter, var(--${p}-gap-sm));
  border-radius: var(--${p}-section-radius, var(--${p}-frame-card-radius, var(--${p}-radius-xl)));
  box-shadow: var(--${p}-frame-card-shadow, none);
}
.${p}-section[data-corners="top"], .${p}-section[data-corners="none"] { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
.${p}-section[data-corners="bottom"], .${p}-section[data-corners="none"] { border-top-left-radius: 0; border-top-right-radius: 0; }
${card}[data-gutter="none"] { margin-inline: 0; }
/* Joined cards: no corners where they meet, and the lower one's shadow stays off the upper one. */
${card}:has(+ ${card}[data-join]) { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
${card} + ${card}[data-join] { border-top-left-radius: 0; border-top-right-radius: 0; }
${card} + ${card}[data-join][data-clip] { clip-path: inset(0 -100vmax -100vmax); }
/* \`clip\`, not \`hidden\`: a scroll container would break sticky children and view() timelines. */
.${p}-section[data-clip] { overflow: clip; }
.${p}-section[data-shape="card"] > :is(.${p}-section-bg, .${p}-section-gradient, .${p}-effect) { border-radius: inherit; }
${cardGaps}

/* ---- motion ------------------------------------------------------------ */
@keyframes ${p}-fade { from { opacity: 0; } }
@keyframes ${p}-rise { from { opacity: 0; transform: translateY(var(--${p}-entrance-distance)); } }
@keyframes ${p}-scale { from { opacity: 0; transform: scale(0.96); } }
@keyframes ${p}-blur { from { opacity: 0; filter: blur(8px); } }
@keyframes ${p}-mask { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes ${p}-slide { from { opacity: 0; transform: translateX(calc(-1 * var(--${p}-entrance-distance) * 2)); } }
/* From the start or the end of the line, so they mirror in right-to-left languages. */
@keyframes ${p}-slide-start { from { opacity: 0; transform: translateX(calc(-30px * var(--${p}-inline-dir, 1))); } }
@keyframes ${p}-slide-end { from { opacity: 0; transform: translateX(calc(30px * var(--${p}-inline-dir, 1))); } }
[dir="rtl"] { --${p}-inline-dir: -1; }
@supports (animation-timeline: view()) {
  [data-entrance]:not([data-entrance="none"]) {
    animation: var(--${p}-entrance-name) linear both;
    animation-timeline: view();
    animation-range: entry 0% entry 40%;
  }
}
[data-entrance="fade"] { --${p}-entrance-name: ${p}-fade; }
[data-entrance="rise"] { --${p}-entrance-name: ${p}-rise; }
[data-entrance="scale"] { --${p}-entrance-name: ${p}-scale; }
[data-entrance="blur"] { --${p}-entrance-name: ${p}-blur; }
[data-entrance="mask"] { --${p}-entrance-name: ${p}-mask; }
[data-entrance="slide"] { --${p}-entrance-name: ${p}-slide; }
[data-entrance="slide-start"] { --${p}-entrance-name: ${p}-slide-start; }
[data-entrance="slide-end"] { --${p}-entrance-name: ${p}-slide-end; }

/* Elements enter once, in their own time: on load here, and runtime/entrance.ts holds the ones still off screen.
   \`backwards\` only, so nothing of the animation stays on the element afterwards. */
.${p}-enter, .${p}-enter-items > * {
  --${p}-entrance-distance: 30px;
  animation: var(--${p}-enter-name) var(--${p}-enter-time, 600ms) var(--${p}-ease) var(--${p}-enter-delay, 0ms) backwards;
}
.${p}-enter-items > .${p}-enter-none { animation: none; }
/* An element waiting beside its place must not widen the page on phones. */
[data-theme]:has(.${p}-enter-x) { overflow-x: clip; }
@media print { .${p}-enter, .${p}-enter-items > * { animation: none !important; } }

/* ---- decor: marks on word ranges (data-decor = preset id, data-decor-kind) */
.${p}-decor { position: relative; white-space: nowrap; }
.${p}-decor[data-decor-kind] { z-index: 0; }
/* Text and background marks may wrap like the words they colour; SVG marks keep the phrase on one line. */
.${p}-decor:is([data-decor-kind="color"], [data-decor-kind="gradient"], [data-decor-kind="underline"], [data-decor-kind="marker"], [data-decor-kind="italic"]) {
  white-space: normal; -webkit-box-decoration-break: clone; box-decoration-break: clone;
}
[data-decor-kind="color"] { color: var(--${p}-decor-color); }
[data-decor-kind="italic"] { font-style: italic; }
[data-decor-kind="gradient"] {
  background: linear-gradient(90deg, var(--${p}-decor-color), var(--${p}-accent-text));
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
[data-decor-kind="underline"], [data-decor-kind="marker"] {
  background-image: linear-gradient(var(--${p}-decor-color), var(--${p}-decor-color));
  background-repeat: no-repeat; background-position: 0 92%;
  background-size: 100% var(--${p}-decor-thickness);
  --${p}-decor-from: 0% var(--${p}-decor-thickness);
}
[data-decor-kind="marker"] { background-position: 0 88%; background-size: 100% 0.45em; --${p}-decor-from: 0% 0.45em; padding-inline: 0.06em; }
.${p}-decor-mark {
  position: absolute; pointer-events: none; overflow: visible; z-index: -1;
  color: var(--${p}-decor-color);
  fill: none; stroke: currentColor; stroke-width: var(--${p}-decor-thickness);
  stroke-linecap: round; stroke-linejoin: round;
}
.${p}-decor-mark path { vector-effect: non-scaling-stroke; }
[data-decor-kind="squiggle"] > .${p}-decor-mark { left: 0; width: 100%; bottom: -0.18em; height: 0.3em; }
[data-decor-kind="stroke"] > .${p}-decor-mark { left: -0.08em; width: calc(100% + 0.16em); bottom: 0.02em; height: 0.55em; fill: currentColor; stroke: none; }
[data-decor-kind="circle"] > .${p}-decor-mark { left: -0.22em; top: -0.18em; width: calc(100% + 0.44em); height: calc(100% + 0.36em); }
[data-decor-kind="box"] > .${p}-decor-mark { left: -0.14em; top: -0.04em; width: calc(100% + 0.28em); height: calc(100% + 0.08em); }
@keyframes ${p}-decor-wipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes ${p}-decor-grow { from { background-size: var(--${p}-decor-from); } }
/* Time-based so above-the-fold heroes draw in on load (a view() timeline never completes there). */
[data-decor-animate="true"] { --${p}-decor-anim: calc(var(--${p}-duration-slow) * 1.4) var(--${p}-ease) var(--${p}-duration-base) both; }
[data-decor-animate="true"] > .${p}-decor-mark { animation: ${p}-decor-wipe var(--${p}-decor-anim); }
[data-decor-animate="true"]:is([data-decor-kind="underline"], [data-decor-kind="marker"]) { animation: ${p}-decor-grow var(--${p}-decor-anim); }

/* ---- effects: aurora and grain are CSS; snow and particles are a canvas island */
.${p}-effect { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: -1; }
.${p}-effect[data-effect-scope="page"] { position: fixed; z-index: 50; }
.${p}-effect[data-effect-schedule]:not([data-effect-live]) { display: none; }
[data-effect-kind="grain"] {
  opacity: var(--${p}-effect-alpha); mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size: calc(160px * var(--${p}-effect-size));
}
[data-effect-kind="aurora"] { opacity: var(--${p}-effect-alpha); }
[data-effect-kind="aurora"]::before, [data-effect-kind="aurora"]::after {
  content: ""; position: absolute; inset: -30%; will-change: transform;
  background: radial-gradient(40% 35% at 30% 40%, var(--${p}-effect-color), transparent 70%),
    radial-gradient(35% 30% at 70% 60%, var(--${p}-accent), transparent 70%);
  animation: ${p}-aurora calc(24s / var(--${p}-effect-speed)) ease-in-out infinite alternate;
}
[data-effect-kind="aurora"]::after { animation-duration: calc(31s / var(--${p}-effect-speed)); animation-direction: alternate-reverse; opacity: 0.7; }
@keyframes ${p}-aurora { from { transform: translate3d(-8%, -4%, 0) rotate(0deg); } to { transform: translate3d(8%, 6%, 0) rotate(25deg); } }

.${p}-effect-canvas { position: absolute; inset: 0; width: 100%; height: 100%; color: var(--${p}-effect-color); }

/* ---- page transition overlay (built by @qubo/blocks/runtime) */
.${p}-transition {
  position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center;
  pointer-events: auto; color: var(--${p}-transition-ink); will-change: transform, opacity, clip-path;
}
.${p}-transition[data-scope="contained"] { position: absolute; z-index: 20; }
[data-transition-bg="solid"] { background: var(--${p}-transition-color); }
[data-transition-bg="translucent"] {
  background: var(--${p}-transition-color);
  -webkit-backdrop-filter: blur(var(--${p}-transition-blur)); backdrop-filter: blur(var(--${p}-transition-blur));
}
[data-transition-bg="radial"] { background: radial-gradient(circle at 50% 50%, var(--${p}-transition-color) 0%, transparent 72%); }
.${p}-transition-icon {
  display: grid; justify-items: center; gap: 14px;
  transform: scale(var(--${p}-icon-scale, 1)) rotate(var(--${p}-icon-rotate, 0deg));
}
.${p}-transition-mark { width: 64px; height: 64px; object-fit: contain; }
.${p}-transition-dot { width: 18px; height: 18px; border-radius: 999px; background: currentColor; margin: 23px; }
.${p}-transition-icon[data-motion="pulse"] > :first-child { animation: ${p}-icon-pulse 1.2s ease-in-out infinite; }
.${p}-transition-icon[data-motion="rotate"] > :first-child { animation: ${p}-icon-spin 1.4s linear infinite; }
.${p}-transition-line { width: 72px; height: 2px; border-radius: 2px; background: currentColor; opacity: 0.85; transform-origin: left; animation: ${p}-icon-line 1.1s ease-in-out infinite; }
.${p}-transition-dots { display: flex; gap: 6px; }
.${p}-transition-dots > span { width: 6px; height: 6px; border-radius: 999px; background: currentColor; animation: ${p}-icon-dot 0.9s ease-in-out infinite; }
.${p}-transition-dots > span:nth-child(2) { animation-delay: 0.15s; }
.${p}-transition-dots > span:nth-child(3) { animation-delay: 0.3s; }
@keyframes ${p}-icon-pulse { 50% { transform: scale(0.86); opacity: 0.7; } }
@keyframes ${p}-icon-spin { to { transform: rotate(1turn); } }
@keyframes ${p}-icon-line { 0% { transform: scaleX(0); } 60% { transform: scaleX(1); transform-origin: left; } 61% { transform-origin: right; } 100% { transform: scaleX(0); transform-origin: right; } }
@keyframes ${p}-icon-dot { 0%, 100% { transform: translateY(0); opacity: 0.4; } 40% { transform: translateY(-5px); opacity: 1; } }

/* ---- brand glyphs: icons from theme.brand.glyphs, masked and filled with currentColor */
.${p}-glyph {
  display: inline-block; flex: none; width: var(--${p}-glyph-size, 1em); height: var(--${p}-glyph-size, 1em); background: currentColor;
  -webkit-mask: var(--${p}-glyph) center / contain no-repeat; mask: var(--${p}-glyph) center / contain no-repeat;
}

/* ---- first-visit intro (theme.motion.intro, rendered inside the theme root) */
.${p}-intro-screen {
  --${p}-intro-out: calc(var(--${p}-intro-hold) + var(--${p}-intro-duration));
  position: fixed; inset: 0; z-index: 2147482000; display: grid; place-items: center; pointer-events: none;
  animation: ${p}-intro-done 1ms linear var(--${p}-intro-out) forwards;
}
html[data-qb-intro-seen] .${p}-intro-screen:not([data-contained]) { display: none; }
.${p}-intro-screen[data-contained] { position: absolute; z-index: 5; container-type: size; --${p}-intro-w: 100cqw; }
.${p}-intro-door { position: absolute; inset: 0; overflow: hidden; }
.${p}-intro-paint { position: absolute; inset: 0; width: var(--${p}-intro-w, 100vw); background-color: var(--${p}-background); }
.${p}-intro-screen[data-exit="doors"] .${p}-intro-door[data-side="start"] { right: 50%; }
.${p}-intro-screen[data-exit="doors"] .${p}-intro-door[data-side="end"] { left: 50%; }
.${p}-intro-screen[data-exit="doors"] .${p}-intro-door[data-side="end"] .${p}-intro-paint { left: auto; right: 0; }
.${p}-intro-screen:not([data-exit="doors"]) .${p}-intro-door[data-side="end"] { display: none; }
.${p}-intro-brand {
  position: relative; width: calc(200px * var(--${p}-intro-scale, 1)); max-width: 70%; color: var(--${p}-heading);
  animation:
    ${p}-intro-brand-in calc(var(--${p}-intro-hold) * 0.55) var(--${p}-intro-ease) both,
    ${p}-intro-grow calc(var(--${p}-intro-hold) + var(--${p}-intro-duration) * 0.4) cubic-bezier(0.22, 1, 0.36, 1) both,
    ${p}-intro-fade-out calc(var(--${p}-intro-duration) * 0.4) ease-in var(--${p}-intro-hold) forwards;
}
.${p}-intro-brand img { display: block; width: 100%; height: auto; }
.${p}-intro-brand img[data-on="light"] { display: var(--${p}-on-light, block); }
.${p}-intro-brand img[data-on="dark"] { display: var(--${p}-on-dark, none); }
.${p}-intro-seam {
  position: absolute; top: 0; bottom: 0; left: calc(50% - 0.75px); width: 1.5px; background: var(--${p}-accent); transform-origin: top;
  animation:
    ${p}-intro-seam calc(var(--${p}-intro-hold) * 0.5) var(--${p}-intro-ease) calc(var(--${p}-intro-hold) * 0.35) both,
    ${p}-intro-fade-out calc(var(--${p}-intro-duration) * 0.5) ease-out var(--${p}-intro-hold) forwards;
}
.${p}-intro-screen[data-exit="fade"] { animation: ${p}-intro-fade-out var(--${p}-intro-duration) var(--${p}-intro-ease) var(--${p}-intro-hold) forwards, ${p}-intro-done 1ms linear var(--${p}-intro-out) forwards; }
.${p}-intro-screen[data-exit="lift"] { animation: ${p}-intro-lift var(--${p}-intro-duration) var(--${p}-intro-ease) var(--${p}-intro-hold) forwards, ${p}-intro-done 1ms linear var(--${p}-intro-out) forwards; }
.${p}-intro-screen[data-exit="doors"] .${p}-intro-door { animation: ${p}-intro-door-start var(--${p}-intro-duration) var(--${p}-intro-ease) var(--${p}-intro-hold) forwards; }
.${p}-intro-screen[data-exit="doors"] .${p}-intro-door[data-side="end"] { animation-name: ${p}-intro-door-end; }
@keyframes ${p}-intro-brand-in { from { opacity: 0; transform: translateY(10px); } }
@keyframes ${p}-intro-grow { to { scale: var(--${p}-intro-grow, 1); } }
@keyframes ${p}-intro-fade-out { to { opacity: 0; } }
@keyframes ${p}-intro-seam { from { transform: scaleY(0); } }
@keyframes ${p}-intro-lift { to { transform: translate3d(0, -100%, 0); } }
@keyframes ${p}-intro-door-start { to { transform: translate3d(-101%, 0, 0); } }
@keyframes ${p}-intro-door-end { to { transform: translate3d(101%, 0, 0); } }
@keyframes ${p}-intro-done { to { visibility: hidden; } }

/* staged intro: opening (media, or the cover itself), cover, brand exit, reveal. The inline script opens it,
   runtime/intro.ts moves data-stage on. Without scripts nothing shows. */
.${p}-intro-screen[data-staged][data-stage] { display: none; animation: none; overflow: hidden; pointer-events: auto; touch-action: none; }
html[data-${p}-intro-stage] .${p}-intro-screen[data-staged][data-stage], .${p}-intro-screen[data-staged][data-stage][data-contained] { display: grid; }
.${p}-intro-screen[data-staged][data-contained] { --${p}-intro-h: 100cqh; }
.${p}-intro-screen[data-staged][data-stage] .${p}-intro-door[data-side] { animation: none; }
.${p}-intro-media { position: absolute; inset: 0; background: var(--${p}-background); }
.${p}-intro-media video { display: block; width: 100%; height: 100%; object-fit: cover; }
.${p}-intro-screen[data-staged] .${p}-intro-brand {
  max-width: min(70%, calc(0.9 * var(--${p}-intro-w, 100vw) / max(1, var(--${p}-intro-to)))); scale: var(--${p}-intro-to); animation: none;
}
.${p}-intro-screen[data-staged] .${p}-intro-seam { animation: none; }
.${p}-intro-links {
  position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box;
  padding: calc(2.5rem + env(safe-area-inset-top, 0px)) 1rem calc(7.5rem + env(safe-area-inset-bottom, 0px)); color: var(--${p}-text);
  font-family: var(--${p}-font-body, inherit); font-weight: 500; font-size: 0.625rem; line-height: 1.5; visibility: hidden; opacity: 0; transition: opacity 0.3s ease, visibility 0.3s;
}
.${p}-intro-links > div { display: flex; justify-content: space-evenly; gap: 1rem; }
.${p}-intro-links a { flex: 1; padding: 1rem 0.25rem; margin-block: -1rem; text-align: center; color: inherit; text-decoration: none; }
.${p}-intro-links a:hover { opacity: 0.8; }
.${p}-intro-links a:focus-visible { outline: 2px solid currentColor; outline-offset: -0.5rem; }
.${p}-intro-screen[data-media] .${p}-intro-links { color: var(--${p}-ink-light); }
.${p}-intro-screen:is([data-stage="media"], [data-stage="cover"]:not([data-media])) .${p}-intro-links { visibility: visible; opacity: 1; }
@media (min-width: 640px) { .${p}-intro-screen:not([data-contained]) .${p}-intro-links { font-size: 0.875rem; } }
@media (min-width: 768px) { .${p}-intro-screen:not([data-contained]) .${p}-intro-links { font-size: 1rem; padding-block: 6rem 11rem; } }
.${p}-intro-screen[data-contained] .${p}-intro-links { font-size: 0.5rem; gap: 0.25rem; padding: 1rem 0.5rem; }
.${p}-intro-screen[data-contained] .${p}-intro-links a { padding-block: 0; margin-block: 0; pointer-events: none; }
.${p}-intro-screen[data-staged][data-contained] .${p}-intro-brand { width: calc(20cqw * var(--${p}-intro-scale, 1)); }

.${p}-intro-screen[data-stage="media"] :is(.${p}-intro-door, .${p}-intro-brand, .${p}-intro-seam) { visibility: hidden; }
.${p}-intro-screen[data-staged][data-media][data-stage="cover"] .${p}-intro-door[data-side] { animation: ${p}-intro-fade-in var(--${p}-intro-cover) ease-out both; }
.${p}-intro-screen[data-staged][data-stage="cover"] .${p}-intro-brand {
  animation: ${p}-intro-fade-in calc(var(--${p}-intro-cover) * 0.5) ease-out both, ${p}-intro-brand-scale var(--${p}-intro-cover) ease-out both;
}
.${p}-intro-screen[data-staged][data-stage="cover"] .${p}-intro-seam { animation: ${p}-intro-seam calc(var(--${p}-intro-cover) * 0.5) var(--${p}-intro-ease) calc(var(--${p}-intro-cover) * 0.35) both; }
.${p}-intro-screen:is([data-stage="brand-exit"], [data-stage="reveal"]) .${p}-intro-media { display: none; }
.${p}-intro-screen[data-staged][data-stage="brand-exit"] .${p}-intro-brand { animation: ${p}-intro-fade-out var(--${p}-intro-brand-exit) ease-in-out both; }
.${p}-intro-screen[data-staged][data-stage="brand-exit"][data-brand-exit="fly-up"] .${p}-intro-brand { animation-name: ${p}-intro-fly-up; }
.${p}-intro-screen[data-staged][data-stage="brand-exit"] .${p}-intro-seam { animation: ${p}-intro-fade-out var(--${p}-intro-brand-exit) ease-out both; }
.${p}-intro-screen[data-stage="reveal"]:not([data-brand-exit="none"]) :is(.${p}-intro-brand, .${p}-intro-seam) { visibility: hidden; }
.${p}-intro-screen[data-staged][data-stage="reveal"] { pointer-events: none; }
.${p}-intro-screen[data-staged][data-stage="reveal"][data-brand-exit="none"] :is(.${p}-intro-brand, .${p}-intro-seam) { animation: ${p}-intro-fade-out calc(var(--${p}-intro-duration) * 0.4) ease-in both; }
.${p}-intro-screen[data-staged][data-stage="reveal"][data-exit="fade"] { animation: ${p}-intro-fade-out var(--${p}-intro-duration) var(--${p}-intro-ease) both; }
.${p}-intro-screen[data-staged][data-stage="reveal"][data-exit="lift"] { animation: ${p}-intro-lift var(--${p}-intro-duration) var(--${p}-intro-ease) both; }
.${p}-intro-screen[data-staged][data-stage="reveal"][data-exit="doors"] .${p}-intro-door[data-side] { animation: ${p}-intro-door-start var(--${p}-intro-duration) var(--${p}-intro-ease) both; }
.${p}-intro-screen[data-staged][data-stage="reveal"][data-exit="doors"] .${p}-intro-door[data-side="end"] { animation-name: ${p}-intro-door-end; }
@keyframes ${p}-intro-fade-in { from { opacity: 0; } }
@keyframes ${p}-intro-brand-scale { from { scale: var(--${p}-intro-from); } }
@keyframes ${p}-intro-fly-up { to { opacity: 0; scale: calc(var(--${p}-intro-to) * 0.6); transform: translateY(calc(var(--${p}-intro-h, 100vh) * -0.4)); } }

/* The page waits: no scroll under the opening, and the header comes in once the intro is gone. */
html[data-${p}-intro-stage]:not([data-${p}-intro-stage="reveal"]) { overflow: hidden; }
html[data-${p}-intro-stage] .${p}-section[data-block="SiteHeader"] { visibility: hidden; }
html[data-${p}-intro-stage] .${p}-site-header { animation: none !important; }

@media (prefers-reduced-motion: reduce) {
  .${p}-intro-screen { display: none; }
  .${p}-intro-screen[data-staged][data-stage][data-contained] { display: none; }
  [data-entrance] { animation: none !important; }
  .${p}-enter, .${p}-enter-items > * { animation: none !important; }
  .${p}-button { transition: none; }
  .${p}-button::before { animation: none; }
  .${p}-button::after { transition: none; }
  [data-decor-animate] > .${p}-decor-mark, [data-decor-animate] { animation: none !important; }
  [data-effect-kind="aurora"]::before, [data-effect-kind="aurora"]::after { animation: none; }
  [data-art-motion] { animation: none !important; }
  .${p}-transition-icon *, .${p}-transition-dots > span { animation: none !important; }
}
`;
