# Plan: Design-system expansion ("the shell") before the HM Froid build

Status: PLAN MODE, nothing in the repo has been changed. Companion to `plan.md` (core plan);
p5-p8 there stay queued. Target: Fable can design HM Froid, then TailG, through the editor and
the block DSL alone, with no one-off CSS.

## 1. Problem statement

Today a section is a bag of fields plus Section Chrome (scheme, width, spacing, background,
edges, art, entrance, hideOn). The theme (`@qubo/stylekit`) owns palette, schemes, type, space,
shape, buttons and a three-field `motion` block. Enough for a cookie-cutter page, not for what a
Fable-grade design actually uses:

- text decoration (a word with a squiggle, paint stroke, box, gradient fill), per locale
- surface treatment beyond "image + overlay" (gradients, grain, patterns, glows)
- a motion system: durations, easings, reveal choreography, hover, page transitions
- ambient and seasonal effects, page- or section-scoped
- navigation variants (dropdown, mega, sidebar sheet, fullscreen with circular reveal)
- a Brand tab (logo set, favicon, OG image, icon set, voice) that presets derive from
- media as real blocks (Image already is; it needs masks, aspect, hover, video/gif parity)

The Shopify critique boils down to: concepts are not native, so every section re-declares them
and AI output has no shared vocabulary. The fix is a small set of **named concepts** that live in
one place (theme or chrome), are addressable by field kinds, rendered by one runtime, and exposed
to AI through the existing JSON-schema export. Features slot into a concept instead of inventing
a bubble.

## 2. The shell: concept tree

Each node is a **concept** with (a) where it is stored, (b) how a field references it, (c) who
renders it. A new feature must name its parent node; if none fits, the tree grows, not the block.

```
Theme (stylekit)                              Document (blocks)
├─ Brand            NEW                       ├─ Section Chrome        EXTEND
│  logos, favicon, og, icon set, voice        │  surface, edges, art, reveal, effect, hideOn
├─ Palette / Schemes  (exists)                ├─ Element modifiers     NEW
├─ Type               (exists)                │  text.decor, media.mask, media.hover
├─ Space / Shape      (exists)                ├─ Nav pattern           NEW (SiteHeader)
├─ Surfaces         NEW                       └─ Page meta             EXTEND
│  gradient, pattern, grain, glow presets        transition override, effect override
├─ Decor            NEW
│  text decoration presets (squiggle, stroke, box, underline, gradient)
├─ Motion           EXTEND
│  tokens (durations, easings), reveal choreography, hover, transition presets, nav motion
├─ Effects          NEW
│  ambient/seasonal presets (snow, particles, grain, aurora), scope, schedule
└─ Nav              NEW
   pattern default, sheet/fullscreen motion
```

### 2.1 Brand (theme)
`theme.brand = { name, logos: { primary, inverse, mark, wordmark }, favicon, ogImage, iconSet:
"lucide" | "phosphor" | "custom", voice: { tone, avoid[] } }`. Media refs reuse the `media`
field shape. Presets elsewhere (transitions, effects) reference `brand.logos.mark` and palette
tokens instead of hardcoding. Editor: "Brand" becomes the first tab of the theme panel.
Storefront: favicon/OG/manifest read from it (ties into the SEO layer already built).

### 2.2 Decor (theme) + `text.decor` modifier (document)
Theme holds named decoration presets: `{ id, kind: "squiggle" | "stroke" | "box" | "underline"
| "gradient" | "circle" | "highlighter", color: RoleRef, thickness, offset, animate }`. Each kind
is an inline SVG or CSS paint under `<span class="qb-decor" data-kind>`.
Document side: field kind `f.decor(of)` stores **character ranges keyed by the hash of the
exact text they were picked on** (built in ds1), so each locale keeps its own:

```
decor: { preset: "squiggle", match: "froid", ranges: [{ hash: "1x9k2a", at: [[6,13]] }, { hash: "0p3d7q", at: [[0,8],[22,27]] }] }
```

`match` is a phrase fallback for AI-written or migrated content when no range hash matches.

Offsets, not words, so "the" twice is fine and multiple highlights per heading work. The
translation `sourceHash` already marks when a source changes, so stale ranges are flagged in
the editor rather than silently misapplied (render guard: a range past the string end is
dropped). Editor: "Configure decoration" on Heading/Eyebrow/Text opens a modal listing the field
in every enabled locale; click or drag words to toggle ranges; preset picker on top. Replaces
the current `highlight` string on Heading (versioned `migrate` converts the matched word to a
range in the source locale).

### 2.2a Buttons (theme)

A button style has a `fill` (solid or a two-stop `gradient`, primary emphasis only), a
`borderColor`, a `shadow` and `hoverShadow`, a `textShadow`, `press` and an `effect`. `shine`
moves a light round the edge of primary and secondary buttons, with pseudo-elements only.
Every colour is a role, resolved on the button so it follows the section's scheme.

### 2.2b Page frame (theme) + Section Chrome `shape`

`theme.frame` says how sections sit on the page: `mode` ("bands" edge to edge, "cards" on a
canvas), `canvasScheme`, `gutter`, `gap` and `radius` per breakpoint (a theme step or exact px),
`shadow`, and what the browser draws around the page (`viewportColor`, `viewportRadius`,
`selection`, `scrollbar`). A section follows the theme or picks `shape` card, band or bare;
`bare` keeps its text colours and shows the canvas. `corners` squares the top or bottom of a
card, `clip` cuts content at its corners. The gap only applies between two cards. The defaults
are bands, so a theme without a frame renders as before.

### 2.2c Fine-tune and node CSS (every node)

Every block and section has two props it does not declare itself: `tune` and `css`. `tune` is
a small typed object per breakpoint (`x`, `y`, `scale`, `rotate`, `origin`, `width`,
`maxWidth`, `minWidth`, `minHeight`, `mt`, `mb`, `ml`, `mr`, `order`, `z`, `opacity`, `hide`),
bounded by the schema; a key that is not set at a width follows the width below. `css` is raw
CSS for the builder audience only, wrapped in the node's selector and checked on save and on
render (no `@import`, no external `url()`, balanced braces). Both are unset by default, so a
document that never uses them is stored and rendered as before.

The node handle is a contract on the render root: each block spreads `nodeRoot(ctx)` (or
`slotRoot(ctx)` when its root is a slot) on the one element that is its layout item. In the
Studio that element takes Puck's drag ref (blocks are registered `inline`, so there is no
wrapper), on the storefront it carries `data-qb-node` only when the node is tuned. `nodeCss`
compiles a document's tuned nodes into one stylesheet; `hide` is written as width ranges.
Layout declarations are `!important` because blocks set some of them inline; the transform
and opacity ones are not, so entrance animations still run. The Doctor lists CSS boxes as a
warning: they are outside what a theme change or the assistant can reach.

### 2.2d Lengths and corners on blocks

A measure on a block is a theme step or an own length, `{ step }` or `{ v, u }`, and can differ per
breakpoint. Corners are always that shape, whichever block they are on (`cornersField` in
`library/frame.tsx`): Container, Embed, Booking, Gallery and article galleries as `radius`, Hero and
SplitMedia as `mediaRadius`. A Container `shadow` is the id of a theme shadow, empty for none. The link
spacing and the sheet corners of the header are one length each, empty for the standard look. Older
documents are converted by the block's `migrate`.

### 2.3 Surfaces (theme) + Section Chrome `surface`
Chrome `background` becomes `surface = { fill: "scheme" | "token" | "gradient" | "media",
gradient?: presetId | inline, media?, overlay, grain?: 0..1, pattern?: presetId, glow?: [...] }`.
Theme holds gradient and pattern presets built from palette roles so they recolor per scheme.
`edges` and `art` stay; `art` gains `parallax` (0..1) and `blend`.

Layered surfaces, as built: `theme.surfaces.presets = [{ id, name, layers }]`, up to six
layers, painted bottom to top. A layer is `gradient` (a theme gradient by id), `radial`
(position, shape, stops that are a role at an alpha, `attach` to the section, the page or the
viewport), `noise`, `sparkle` or `art` (a media asset, a second one from `lg`, fit, position,
flip, `clipTo` one half), each with an opacity and a blend mode. Built in: `grain-fine`,
`grain-sand`, `grain-card`, `spotlight`. They are used by id in Chrome `background.surface`,
Container `surface` and `frame.canvasSurface`; `gradient` and `texture` keep working.

Paint order in a section: media, overlay, gradient, texture, surface, effect, art, content.
`SurfaceLayers` renders each layer as a direct child of the box it paints, because a wrapper
would isolate the blend modes from the box's background. A box without a stacking context of
its own takes `data-surface-host`. A surface lies under the content: grain that must also
cover a card on the canvas goes in that card's own surface.

### 2.4 Motion (theme, extend) + Chrome `reveal` + element `hover`
- Tokens: `motion.durations = { fast, base, slow, page }`, `motion.easings = { standard,
  emphasized, exit, spring }` (cubic-bezier strings); `profile` and reduced-motion stay.
- Reveal (replaces `entrance`): `{ preset: fade|rise|scale|blur|mask|wipe, stagger, duration?,
  delay?, once }`. Children of Grid/Columns/Stack stagger automatically.
- Built so far for elements: `entrance` and `entranceDelay` on Stack, Container and Image, per
  side on Columns and per item on Grid. They play once in time, and the runtime holds those off
  screen or behind the intro. `slide-start` and `slide-end` mirror in right-to-left languages.
- Hover: element modifier for Card/Image/Button: lift, zoom, tilt, underline-slide.
- Transitions: `motion.transitions = { active: presetId | "none", presets: [{ id, kind:
  "translucent" | "icon" | "fullscreen" | "wipe", background: solid|gradient|role, icon: {
  source: brand.mark|asset, scale, rotation, anim: pulse|rotate|line|dots }, durationIn,
  durationOut, minVisible, easing }] }`. Three built-ins; users save/delete their own; defaults
  derive colours and icon from Brand.
- Nav motion: `motion.nav = { enter: slide|fade|zoom-circle, exit: slide|fade, duration }`.
- Editor controls: `DurationField` (slider, 100 ms steps, raw input), `EasingField` (preset
  select plus bezier text). A "Test" button plays the transition on the canvas.

### 2.5 Effects (theme) + Chrome `effect` + page override
`theme.effects = { presets: [{ id, kind: "snow" | "particles" | "grain" | "aurora" | "orbs" |
"confetti", density, speed, colour roles, scope: "page" | "section" }], active?: presetId,
schedule?: { from: "12-01", to: "01-06" } }`. Section Chrome gets `effect: presetId | "inherit"
| "none"`. One `<canvas class="qb-effect">` per scope, paused off-screen and under
`prefers-reduced-motion`. Theme default plus section override: both scopes, section wins.

### 2.6 Nav pattern (SiteHeader)
`pattern: "bar" | "bar-mega" | "sidebar" | "sheet" | "fullscreen"`, plus `menu: drop|sheet|fullscreen`
(small screens), `megaColumns`, `side: left|right|top|bottom` and `position: static|sticky|overlay`. Built (ds4): menu panels
are native popovers, motion comes from `theme.motion.nav` in CSS, the site runtime adds polish only.
Header: an overlay header floats over the first section and takes its ink from the page setting
`headerTone`. A sticky or overlay header can hide on the way down and return on the way up. Both
publish `--qb-header-h`. The underline of the active link slides between links by script and stands
still without it. The side sheet has its own width, corners (one length, empty for the standard ones), surface and blur, and every menu has a
footer slot. In the Studio canvas the menu is not a popover (`data-canvas-open`), because the top
layer would cover the selection frame. `collapseAt` picks the width from which the full navigation
shows (`library/header-css.ts`); a bar whose links do not fit still collapses by itself.

### 2.6b Intro (theme.motion.intro)
Two kinds, chosen by `introStaged`. The plain intro is a cover in CSS that also plays without a script.
The staged intro has a video or picture, links, an end on scroll, key, tap or video end, a brand exit,
or a page entrance. It runs in `runtime/intro.ts` through `media`, `cover`, `brand-exit` and
`reveal`, written to `data-qb-intro-stage` on `<html>`. Without a script or with reduced motion it
does not show and no video is downloaded. The header stays hidden until it ends.

### 2.7 Media modifiers (Image/Video)
`mask: none|circle|blob|arch|rounded|custom-svg`, `aspect`, `hover`, `caption`, `parallax`.
Video gains a gif-style autoplay/loop/muted preset and poster from focal.
Built (ds5): `mask: none|circle|arch|squircle|blob|slant|custom`, `hover: zoom|lift|color|shine`,
`reveal: fade|rise|wipe|grow`, `parallax: subtle|strong`, `captionPosition: below|overlay`, all CSS on
`.qb-media-frame`. Video shares mask, reveal and parallax; ambient loops pause off-screen. Card `hover`.

### 2.8 Page meta (document)
`page.transition?: presetId | "none"`, `page.effect?: presetId | "none"` override theme.
Built: stored on the document root (`root.props`), empty means "follow the theme". A page's
transition plays when a visitor leaves that page (the next page uncovers with the same
preset). A page effect is always on; only the theme's own effect follows its date window.
`headerTone` says whether the header writes in light or dark ink on this page.

### 2.9 Actions, toasts and the overlay
A link can also be a WhatsApp chat (`arg` is the message), directions in the maps app, or an
action on the page: `share`, `copy`, `scroll-top`, `back`, `open-chat`, `install-app`,
`open-consent`. A feature answers with `registerAction(doc, name, handler)`; the answered names
are listed on `<html data-qb-actions>`, and CSS hides a trigger nobody answers. In the Studio
canvas it stays visible, with a dashed outline. Short messages come from `showToast`, placed by
`theme.frame.toast`. What floats over every page (`ScrollTop`, later bars and banners) goes in the
`overlay` section group, rendered after the footer; older sites get theirs when it is first opened.

### 2.10 Tabs and long documents
`Tabs` keeps its panels in an `f.list` with a slot in each item, so a panel holds any blocks. The
HTML is the panels below each other, each with its heading; `runtime/tabs.ts` makes them tabs and
CSS swaps the bar for the headings, so search engines, print and pages without JavaScript get
everything. A panel's id is its anchor, and `#anchor` (or the id of anything inside a panel) opens
it. The Studio rebuilds slot content when a block or the editor config changes, so the canvas
remembers the open tab per node id and puts it back before the next paint. `Text` has `numbered`
(h2 as article, h3 as clause, CSS counters, wording from `document-words.ts`) and `measure` for
the line length.

### 2.10b Booking (section)

`Booking` picks a provider and a mode; `library/booking.ts` turns the account into a frame, a
script widget or a link. A new provider is one entry there, plus one in `runtime/booking.ts` when it
brings a script. Colours of a script widget come from the theme (`--qb-primary` and the frame's
background), so the section has no colour fields. Height is per breakpoint and takes px, vh or svh.

### 2.11 Consent (site setting) + gated third-party content

`site_settings.consent` (Settings > Privacy, `@qubo/shared/consent`) decides whether a site asks, for
which categories (functional, analytics, marketing), how the banner looks (bar, card or modal) and
what it says per language. Colours, type and buttons are the theme's: no tokens of its own. `ThemeRoot`
renders the banner closed from `metadata.consent`; `runtime/consent.ts` opens it, keeps the answer in
the `qb_consent` cookie and answers the `open-consent` action. A block with third-party content wraps
it in `consentGate(ctx, { category, root }, render)` from `library/consent.tsx`, which shows a
placeholder until the visitor agrees and nothing extra when the site has no banner or in the editor.

### 2.12 Nudges and installed-app visibility

`Nudge` (`library/nudge.tsx`) holds any content and comes up by itself. One block, five forms: `toast`,
`banner`, `card` leave the page usable, `modal` and `sheet` block it. It is normally placed in the
`overlay` group, so it is on every page. Its rules (`when`, `who`, `frequency`) travel as JSON on a closed
`<dialog>` and `runtime/nudges.ts` decides in the browser, so pages stay cacheable and a visitor without
JavaScript never sees one.

- One at a time, in the order they came up, after the intro, page transition, consent banner and any
  open dialog.
- A showing counts when it appears, not when it is closed. When a limit cannot be stored, it stays away.
- `localStorage`: `qb-nudge:<id>` holds count and last time, `qb-visits` only exists on sites with a
  nudge for new or returning visitors.
- In the Studio nudges are open and in line, so several can be edited without covering each other.

Every section can also be hidden in the browser or in the installed app (`hideOn.browser`,
`hideOn.standalone`, CSS `display-mode`). The Studio ignores these two so the section stays editable.

### 2.13 Image cluster

`ImageCluster` (`library/cluster.tsx`) arranges one to four pictures as cards: single, pair, trio or a
two by two square, by how many have a file. `clusterLayout` is a pure function that returns every place
in card widths, so CSS scales the whole cluster with one length, `--qb-cluster-u`, and it shrinks to its
container without a script.

- Cards share one height. The size is the average card width, and Fine-tune `maxWidth` narrows it further.
- Cards are laid out at the size they are drawn, never scaled up, so `sizes` picks the right variant.
- A place is a set of `--qb-slot-*` variables. `runtime/cluster.ts` rotates by handing them to other
  cards, on a timer that only runs on screen in a visible tab, or on a click.
- Reduced motion, motion profile `none` and the Studio canvas keep the cluster as rendered.

### 2.14 App (site setting) and page kinds

`site_settings.app` (Settings > App, `@qubo/shared/app`) makes a site installable: name, icon, start
page, shortcuts and the texts of the install window per language. It has no tokens of its own. The
icon falls back to the brand mark, and the colour is the browser bar colour of the theme, or the page
background when that is not set. The `install-app` action opens the browser's own prompt where there
is one and otherwise `InstallSheet`, which shows the steps for the visitor's browser.

A page has a `kind`. `page` is the default; `app` is a screen of the installed site, without header,
footer or search listing, and with padding for the notch and the home bar. `pageKinds` in
`page-settings.ts` says per kind what is left out, so a new kind is a new row there.

### 2.15 Screens (table) and the `screen` page kind

A screen is a TV in the venue: a row with a token, a page, an orientation and "default". A page of
kind `screen` has no header, footer or overlay and is not in search. The storefront plays it in a
frame of exactly 1920 x 1080 (or 1080 x 1920) that is scaled to fit, so breakpoints and `vw` behave
the same on every TV. A portrait screen on a landscape TV gets bars at the sides, it is not turned.
The Studio opens these pages at the TV size. What does not fit in the height is cut off on the TV.
Not there yet: playlists, schedules, differences per screen, playing after a restart without network.

### 2.16 Content blocks: accordion, table, callout, tiles, spotlight

- `AccordionItems` (`library/accordion.tsx`) is the only accordion: the `Accordion` block and the `Faq`
  section both render through it. It is `<details>` with a shared `name`, so one closes the other without
  a script, and the height grows in CSS where the browser has `::details-content`. The canvas shows every
  answer open so each can be edited.
- `Table` cells are plain text. Rich text has no tables: Puck's Tiptap build ships no table extension. On
  phones a table scrolls in its own box, or each row becomes a card with `data-label` in front of each cell.
- `Callout` takes its tone from the theme (`info` is the brand colour, `note` the text colour); only the
  warning amber is a constant.
- Tiles are a look, not a block: `Tabs` `style: tiles` keeps the tab list, `SocialLinks` `look: tiles` uses
  the brand colours listed per platform in `library/actions.tsx`.
- `Gallery` `layout: spotlight` links its thumbnails to the files and `runtime/gallery.ts` turns them into a
  switch. The frame fits the tallest picture, so switching never moves the page.

## 3. Runtime decisions

- **Storefront motion runtime**: CSS first (scroll-driven `animation-timeline: view()` already
  exists). View Transitions API for page transitions, with a `motion`-powered overlay only when
  the preset needs an icon or min-visible timing. Use `motion` (`motion/react` mini API, a few
  kB) rather than full framer-motion or react-spring; it is already in the admin tree and the
  storefront currently has zero motion deps. Everything gated by `prefers-reduced-motion` and
  `theme.motion.profile`.
- **Transition controller** (lesson from Kyf Moves swap-handler): one `<PageTransition>` island
  at the layout root. States: idle → covering (durationIn) → held (until navigation settles AND
  minVisible elapsed) → revealing (durationOut) → idle. Driven by Next `useLinkStatus` /
  `usePathname` plus the View Transition promise; no link wrappers; remounts are a non-issue
  because the island lives above the route segment. Hold time = max(minVisible, durationIn)
  measured from cover start, so the maths cannot go negative.
- **Icons**: Lucide stays the working set, but icon set becomes a Brand choice so Phosphor (or
  an uploaded sprite) can replace it without touching blocks.
- **Storage**: everything new lives in theme JSON and document JSON. No DB migration. One
  document migration (Heading `highlight` → `decor.ranges`) via the existing versioned `migrate`.
- **AI surface**: concepts are preset ids, so the JSON schema exposed to AI lists enums; the
  model picks from the theme instead of inventing CSS.

## 4. Taste guardrails (encoded, not just documented)
A design-review checklist in a new `qubo-design-language` skill plus Doctor rules in the theme
panel: pure white backgrounds, gradients everywhere, three-card rows with icons, Inter / Geist /
Space Grotesk as display font, uniform soft radius, shadows on every card, emoji in copy, "not X
it's Y" copy, missing TOS/privacy links, missing skeletons. The elayadesign skill is adapted (its
Geist and Tailwind-scale rules conflict with our Utopia scale and font policy), not copied
verbatim. Humanizer is installed as-is and runs on every piece of site copy.

## 5. Skills to install (P0)

| Source | Skill | Why |
| --- | --- | --- |
| mattpocock/skills | grill-me, grilling | the "grill me" session Ali asked for |
| mattpocock/skills | tdd, diagnosing-bugs | testing discipline we lack |
| mattpocock/skills | code-review, pr | gates before `--no-ff` merges |
| mattpocock/skills | codebase-design, improve-codebase-architecture | periodic deepening survey |
| mattpocock/skills | to-tickets, handoff, writing-for-agents | planning and HANDOFF hygiene |
| mattpocock/skills | prototype | throwaway HTML to test transitions/effects before wiring |
| blader/humanizer | humanizer | copy for HM Froid / TailG |
| elayadesign | landing-page-design (adapted) | page structure and copy; visual rules overridden |
| ours | qubo-design-language | the concept tree, taste guardrails, how to add a concept |

Skipped: triage, to-spec, implement, implement-spec, wayfinder, setup-matt-pocock-skills (issue
tracker driven; we use HANDOFF plus SQL todos), teach, wizard, ask-matt, research, retro.
Not a conscious earlier decision: the Pocock skills were simply never installed.

Install path `.agents/skills/<name>/SKILL.md`. `npx skills add` writes to other agents' folders;
copy the resulting `SKILL.md` files in and delete generated folders.

## 6. Phases and todos

| id | phase | scope | gate |
| --- | --- | --- | --- |
| ds0-skills | P0 | install skills from section 5, write `qubo-design-language` skeleton | files exist, no em-dashes |
| ds1-schema (done) | P1 | stylekit: brand, surfaces, decor, motion v2, effects, nav schemas with defaults and migration of the 4 themes; blocks: `f.decor(of)`, `f.duration`, `f.easing`, `f.preset(kind)`; chrome: surface, reveal, effect; Heading highlight migration | tsc, bun test (round-trips, hm-froid theme migration), JSON schema lists presets |
| ds2-editor (done) | P2 | theme panel: Brand, Surfaces, Decor, Motion (tokens, transitions, tester), Effects tabs; block panel: DurationField, EasingField, PresetField, per-locale range modal | Playwright: set fr/nl ranges on HM hero, save a transition preset, Test plays |
| ds3-runtime (done) | P3 | storefront: decor, surface, reveal choreography, `motion` dep, PageTransition island (View Transitions), effects canvas | real request on HM preview host, Lighthouse perf within 5 pts, reduced-motion check |
| ds4-nav (done) | P4 | SiteHeader patterns bar-mega / sidebar / sheet / fullscreen with nav motion, no-JS fallback kept (native popover) | Playwright at 3 viewports |
| ds5-media (done) | P5 | Image/Video masks, aspect, hover, parallax; Card hover | visual check |
| ds6-hmfroid | P6 | HM Froid theme and pages built with the new concepts, humanizer pass, design-review checklist | Ali review, publish |
| ds7-tailg | P7 | TailG same | Ali review, DNS switch |

Dependencies: ds1 → ds2, ds3; ds3 → ds4, ds5; ds2 + ds3 + ds4 + ds5 → ds6; ds6 → ds7. ds0
independent. Each phase: branch `ali/feat-ds<N>-<slug>` from staging, changeset, HANDOFF entry,
`--no-ff` merge. Core-plan todos stay pending.

Effort: ds0 small; ds1 and ds3 largest; ds2 medium-large; ds4/ds5 medium; ds6/ds7 are design
time more than engineering time.

## 7. Clarifying questions (answer, or the default applies)

1. Decoration ranges: offsets in the document (default) vs. inline markers in the text
   (`==word==`). Offsets chosen because markers leak into translation APIs and SEO text.
2. Motion library: `motion` mini API (default) vs. react-spring.
3. Effects scope: theme default plus section override (default).
4. Icons: keep Lucide default and add Phosphor as a Brand option now (default), or defer.
5. elayadesign skill: adapt (drop Geist / Tailwind-scale rules) rather than verbatim (default).
6. Heading `highlight`: migrate and remove (default) or keep a deprecated alias one release.
7. ds6-hmfroid: content only until stripe-keys is unblocked (default), or include test checkout.
