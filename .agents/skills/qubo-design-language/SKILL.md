---
name: qubo-design-language
description: The concept tree every Qubo site design is built from (Brand, Surfaces, Decor, Motion, Effects, Nav, Media) and the taste review a page must pass. Use when designing a customer site, adding a block or field, or adding any visual feature to the editor or storefront.
---

# Qubo design language

A site is designed by choosing and tuning **concepts**, never by writing one-off CSS. A concept
lives in exactly one place, is referenced by id from documents, rendered by one runtime and
listed in the JSON schema the AI sees. Plan: `docs/plans/design-system.md`.

## Concept tree

| Concept | Stored in | Referenced from | Rendered by |
| --- | --- | --- | --- |
| Brand (logos, mark, favicon, OG image) | `theme.brand` | transitions, SEO, header | storefront layout, SiteHeader |
| Palette, schemes | `theme.palette`, `theme.schemes` | `f.scheme`, `f.token`, RoleRef | `compileTheme` vars |
| Type (font roles, fluid or fixed steps, uploaded fonts) | `theme.typeset` | `f.fontRole`, `f.step("type")`, `typeFields` in `library/type.tsx` (weight, italic, tone, tracking, leading) | `compileTheme` (`--qb-font-<role>*`, `--qb-step-N`, `@font-face`), `fontPreloads` |
| Text shadows | `theme.shape.textShadows` | `f.preset("textShadow")` | `[data-text-shadow]` rules in `compileTheme` |
| Line breaks per breakpoint and locale | on the element | `f.breaks(of)`, plain-text fields only | `Decorated` (`<br class="qb-br" data-bp>`), CSS in `library/styles.ts` |
| Space, shape | `theme.space`, `theme.shape` | `f.step("space")` | `compileTheme` |
| Buttons (fill or gradient, border, shadow at rest and on hover, shine, press) | `theme.buttons`, `theme.shape.shadows` (`paint` follows the section) | `f.buttonStyle`, `f.emphasis` (`primary`, `secondary`, `soft`, `outline`, `ghost`, `link`), Button `trail` | `buttonRules` in `compileTheme` (scheme colours are set on `.qb-button`, never on the root), button CSS in stylekit `base.ts` |
| Surfaces (gradients, textures, layered presets: gradient, radial, noise, sparkle, art) | `theme.surfaces` | Chrome `background`, Container `surface`, `theme.frame.canvasSurface` | `SectionChrome`, `SurfaceLayers` (`core/surface.tsx`), one CSS rule per layer from `compileTheme` |
| Page frame (cards on a canvas, gutters, corners, browser colour, selection, scrollbar) | `theme.frame` | Chrome `shape`, `corners`, `clip` | stylekit `frameRules` + base CSS, `ThemeRoot`, storefront `generateViewport` |
| Edges, art, entrance | Section Chrome fields | every section | `core/chrome.tsx`, stylekit base CSS |
| Element entrance (once, on load or on scroll) | block props `entrance`, `entranceDelay` | Stack, Container, Image; per side on Columns, per item on Grid | `library/entrance.ts` (`entranceFields`, `entranceStyle`), `.qb-enter` in stylekit `base.ts`, `runtime/entrance.ts`. A section's `entrance` follows the scroll position, an element's plays in time |
| Ambient movement (a slow pulse or float that never ends) | block prop `ambient` | Image, Logo | CSS keyframes on `data-ambient`; still in the editor, with reduced motion and with motion profile `none` |
| Decor (word highlights per locale) | `theme.decor` | `f.decor` on text fields | `Decorated` / `DecorMark` (`core/decor.tsx`) |
| Motion tokens, nav enter/exit | `theme.motion` | Chrome `entrance`, SiteHeader | stylekit CSS vars, `data-enter`/`data-exit` |
| Page transitions | `theme.motion.transitions` | theme default | `runtime/transition.ts` |
| Intro (cover, or a staged opening with video, links, brand exit) | `theme.motion.intro` | theme only | `Intro` in `theme.tsx`; `introStaged` picks the plain CSS cover or the staged one, `runtime/intro.ts` runs the stages and sets `data-qb-intro-stage` on `<html>`. Anything that waits for the intro watches `data-qb-intro-seen` |
| Effects (snow, particles...), schedule | `theme.effects` | Chrome `effect`, theme page effect | `runtime/effects.ts`, `PageEffect` |
| Nav patterns (position, hide on scroll, active link, sheet look) | SiteHeader `pattern`, `menu`, `side`, `position`, `collapseAt`, sheet fields, footer slot; measures `logoHeight`, `logoShift`, `barHeight`, `sideSpacing`, `corners`, `linksAlign` (`center-bar` centres in the whole bar), `linksShift`, `linkSpacing`, `ctaSize`, `menuButton`; page setting `headerTone` | `theme.motion.nav` | native `popover` + `runtime/nav.ts`; in the Studio canvas a plain element, so the selection frame stays on top |
| Media modifiers | Image/Video `mask`, `hover`, `reveal`, `parallax`; Card `hover` | | `.qb-media-frame` CSS + `runtime/media.ts` |
| Actions (share, copy, back to top, back, open chat...), toasts | link value `{ kind: "action", value, arg }`; `theme.frame.toast` | any `f.link` | `linkTarget` writes `data-qb-action`, `registerAction` in `runtime/actions.ts` answers, `showToast` in `runtime/toast.ts` |
| Tabs, numbered documents | `Tabs` block (`tabs[]` with a slot each); `Text` `numbered`, `measure` | `#anchor` in any link | stacked panels in HTML, `runtime/tabs.ts`, CSS counters |
| Accordion, table, callout, tiles, one large picture with thumbnails | `Accordion`, `Table`, `Callout` blocks; `Tabs` `style: tiles`; `SocialLinks` `look: tiles`; `Gallery` `layout: spotlight` | block | `library/accordion.tsx` (the FAQ section renders through it), `library/table.tsx`, `library/callout.tsx`, `runtime/gallery.ts` |
| Overlay (what floats over every page) | section group `overlay` | Studio view "Overlay" | storefront `lib/render.tsx`, after the footer |
| Consent (cookie banner, gated third-party content) | `site_settings.consent` (Settings > Privacy) | link action `open-consent` | `ConsentBanner`, `consentGate` (`library/consent.tsx`), `runtime/consent.ts`. Any block that loads something from another provider goes through `consentGate` |
| Online booking | block props `provider`, `account`, `mode`, `height` | `Booking` (needs the `booking` capability) | `library/booking.ts` (providers), `library/sections/booking.tsx`, `runtime/booking.ts` (script widgets, after consent). The account falls back to the `salonized` integration |
| Nudge (toast, banner, card, modal, sheet that comes up by itself) | `Nudge` block props `when`, `who`, `frequency` | block, normally in the overlay | `library/nudge.tsx`, `runtime/nudges.ts` (rules, queue, storage). A new form or moment goes here, not in a new popup block |
| Image cluster (overlapping or spread picture cards) | `ImageCluster` block props `spread`, `depth`, `drop`, `tilt`, `rotate` | block | `library/cluster.tsx` (`clusterLayout`), `runtime/cluster.ts`. Any composition of up to four pictures is a setting here, not a new block |
| App (installable site, app screens) | `site_settings.app` (Settings > App); page setting `kind` (`page`, `app`) | link action `install-app` | `@qubo/shared/app`, storefront `lib/app.ts` (manifest, icons), `library/install.tsx`, `runtime/app.ts`. What a page kind drops or allows is a row in `pageKinds` (`page-settings.ts`), never an `if` in a renderer |
| Screens (a page on a TV in the venue) | `screen` table (token, page, orientation, default); page setting `kind: screen` | admin Screens, address `/screen/<token>` | storefront `components/screen-player.tsx` around a frame of exactly 1920 x 1080 or 1080 x 1920; `packages/studio/src/screens.ts`. A TV design is an ordinary page at the TV size in the Studio, never a separate set of blocks |
| Fine-tune and node CSS (per node, per breakpoint: offset, scale, rotate, size, margins, order, layer, hide; builder-only CSS box) | node props `tune`, `css` (added to every block in `core/define.tsx`) | `nodeRoot(ctx)` / `slotRoot(ctx)` on each block root, the Doctor ("Custom CSS") | `nodeCss` in `core/node-styles.ts`, one `<style data-qb-nodes>` per document, selector `[data-qb-node="<id>"]` |

Editor surfaces: theme panel tabs in `apps/qubo-admin/components/studio/theme/` (brand,
palette, schemes, typography, buttons, frame, surfaces, decor, transitions, effects, doctor) and
field controls in `studio/design-fields.tsx`.

## Runtime

One framework-free island: `startSiteRuntime` (`packages/blocks/src/runtime/site.ts`), mounted
by the storefront's `components/site-runtime.tsx`. It starts nav, media, effects, decor
reveal and overlay page transitions. Everything else is CSS (`@starting-style`, scroll-driven
`animation-timeline`, `popover`), so pages work without JavaScript and under reduced motion.
No animation library: CSS plus WAAPI.

Preview hosts render the theme **draft**; live hosts the published theme. The studio canvas
runs `startCanvasRuntime` (effects, header menus, ambient video; scheduled effects always
shown) and a toolbar button plays the page's transition over the canvas. Page settings live
on the document root (`root.props.transition` / `.effect`, `""` = theme, `"none"` = off),
resolved by `page-settings.ts`; header and footer groups do not get them.

Before adding a feature, name its row. If no row fits, add a row here and in the plan first,
then build it. Never add the same idea as a per-block field in two places.

## One helper per job

Use these, never a second copy. All paths are in `packages/blocks/src`.

| Job | Helper |
| --- | --- |
| Value per breakpoint on a block | `f.responsive(...)`, with `responsiveStyle` in `core/responsive.ts` for the CSS |
| Theme step or own length | `f.length(scale)`, stored `{ step }` or `{ v, u }`; `lengthCss` and `lengthPx` from stylekit |
| Corners | `cornersField` and `cornersCss` in `library/frame.tsx`; a border, shadow and corners together are `f.frame` |
| Width or height in px, vh, % | `sizeField` and `sizeCss` in `library/size.ts` |
| Space between items | `gap` in `core/responsive.ts` |
| Built-in words per language | `wordsFor` and `wordsIn` in `core/words.ts` |
| Structured data | `JsonLd` and `faqPage` in `json-ld.tsx` |
| Apple devices | `isIos` and `isIpad` in `runtime/device.ts` |
| Came from a page of this site | `referredBySite` in `core/arrival.ts` |

A stored shape that changes needs a new block `version` and a `migrate`, with a test on an old document.

## Adding a concept

1. Schema in `@qubo/stylekit` (`schema.ts`) with defaults that keep existing themes unchanged.
2. Presets are arrays of `{ id, label, ... }`; documents reference `id`. Built-in presets are
   derived from palette roles and Brand so they recolour per scheme and per customer.
3. Field kind in `@qubo/blocks` `core/fields.ts` so Zod, Puck and the AI JSON schema all come
   from one declaration.
4. Editor control in `apps/qubo-admin/components/studio/` (theme panel tab or field control).
5. Runtime: CSS first. Client JavaScript only as an island, lazy, paused off screen, and off
   under `prefers-reduced-motion` and `theme.motion.profile = "none"`.
6. A `bun test` for the schema round trip and a Playwright check of the control.

## Designing a customer site

1. Load `landing-page-design` for structure and copy, `humanizer` for every sentence.
2. Brand first: logos, favicon, OG image, voice. Then palette and schemes, then type.
3. Pick at most one signature move per page (a decorated word, a transition, a seasonal
   effect, an edge shape). Restraint reads as quality.
4. Use real photos of the business. Masks and edges give stock-free pages character.
5. Every locale gets its own decor ranges and its own copy.

## Taste review (run before showing a page)

Fails the review unless the customer asked for it:

- pure `#fff` page background, purple on black, neon or default pastel palettes
- gradients on every surface, rainbow accents, glow orbs, dot grids
- Inter, Geist or Space Grotesk as the display font
- one soft radius on everything, a drop shadow on every card, liquid glass
- three icon cards in a row as the only argument, bento grids, terminal windows
- emoji, sparkle icons, checkmark bullet lists, animated arrows
- hover animation on everything, entrance animation on every element
- generic testimonials without a name and context, three pricing tiers by reflex
- copy with em-dashes, "not X, it's Y", "elevate", "seamless"
- no privacy policy or terms, no skeleton loading states, no real product or work photos

The theme Doctor flags the ones it can detect (font choice, white background, contrast).
