import { z } from "zod";
import { breakpointNames, type Breakpoint } from "./breakpoints";
import { LinkSchema } from "./link";

/**
 * StyleKit theme model, v1.
 *
 * The one rule that shapes everything here: a colour value lives in exactly
 * one place — the palette. Schemes, buttons and shadows only *reference*
 * palette tokens, so "make the cream a bit brighter" is a single edit that
 * every scheme picks up.
 */

export const THEME_SCHEMA_VERSION = 1;

const slug = z
  .string()
  .min(1)
  .max(48)
  .regex(/^[a-z][a-z0-9-]*$/, "lowercase letters, digits and dashes");

// ---------------------------------------------------------------- palette ---

export const tokenGroups = [
  "brand",
  "neutral",
  "accent",
  "feedback",
  "custom",
] as const;
export type TokenGroup = (typeof tokenGroups)[number];

export const PaletteTokenSchema = z.object({
  id: slug,
  name: z.string().min(1),
  /** Why this colour exists — the comment you'd write above a CSS variable. */
  description: z.string().default(""),
  group: z.enum(tokenGroups).default("custom"),
  /** Brand colours the merchant must not edit (builder can unlock). */
  locked: z.boolean().default(false),
  /** Any CSS colour the parser understands; normalised to OKLCH on compile. */
  value: z.string().min(1),
});
export type PaletteToken = z.infer<typeof PaletteTokenSchema>;

// ---------------------------------------------------------------- schemes ---

/**
 * Semantic roles a scheme assigns. Only the first four are required; the
 * rest fall back (see `roleFallbacks` in resolve.ts), which is what lets an
 * "essential" theme stay small without being broken.
 */
export const requiredRoles = [
  "background",
  "text",
  "primary",
  "onPrimary",
] as const;

export const optionalRoles = [
  "backgroundAlt",
  "surface",
  "onSurface",
  "textMuted",
  "heading",
  "accent",
  "onAccent",
  /** Accent used as text (eyebrows, highlighted words, ratings); `accent` is a fill. */
  "accentText",
  "secondary",
  "onSecondary",
  "link",
  "border",
  "focusRing",
] as const;

export const roles = [...requiredRoles, ...optionalRoles] as const;
export type Role = (typeof roles)[number];

/** A tweak applied to a referenced token, compiled to CSS relative colour. */
export const ColorMixSchema = z.object({
  /** Added to OKLCH lightness, -1..1 (e.g. 0.04 = slightly lighter). */
  lightness: z.number().min(-1).max(1).optional(),
  /** Multiplies chroma, 0..2 (0 = greyscale). */
  chroma: z.number().min(0).max(2).optional(),
  /** Opacity 0..1. */
  alpha: z.number().min(0).max(1).optional(),
});
export type ColorMix = z.infer<typeof ColorMixSchema>;

/**
 * `"cream"` or `{ token: "cream", mix: { alpha: 0.6 } }`. Never a raw colour:
 * the doctor flags anything that isn't a palette token id.
 */
export const RoleRefSchema = z.union([
  slug,
  z.object({ token: slug, mix: ColorMixSchema.optional() }),
]);
export type RoleRef = z.infer<typeof RoleRefSchema>;

export const RoleMapSchema = z
  .object({
    background: RoleRefSchema,
    text: RoleRefSchema,
    primary: RoleRefSchema,
    onPrimary: RoleRefSchema,
  })
  .extend(
    Object.fromEntries(optionalRoles.map((r) => [r, RoleRefSchema.optional()])) as {
      [K in (typeof optionalRoles)[number]]: z.ZodOptional<typeof RoleRefSchema>;
    },
  );
export type RoleMap = z.infer<typeof RoleMapSchema>;

export const SchemeSchema = z.object({
  id: slug,
  /** Named by use case — "Cream canvas", "Navy spotlight" — never "Scheme 7". */
  name: z.string().min(1),
  description: z.string().default(""),
  light: RoleMapSchema.optional(),
  dark: RoleMapSchema.optional(),
});
export type Scheme = z.infer<typeof SchemeSchema>;

/**
 * `dual` ships light + dark and lets the visitor/OS choose. The single modes
 * are a *collapsed* theme: only one mapping exists and no dark CSS is emitted.
 */
export const modeStrategies = ["dual", "light", "dark"] as const;
export type ModeStrategy = (typeof modeStrategies)[number];
export type Mode = "light" | "dark";
/** What a dual theme shows first: one of its modes, or whatever the visitor's OS prefers. */
export const defaultModes = ["system", "light", "dark"] as const;
export type DefaultMode = (typeof defaultModes)[number];

// ------------------------------------------------------------- typography ---

export const fontRoles = ["display", "heading", "body", "accent", "mono"] as const;
export type FontRole = (typeof fontRoles)[number];

/** A colour taken from the scheme the effect sits in, so presets recolour per section. */
export const PaintSchema = z.object({
  role: z.enum(roles).default("primary"),
  alpha: z.number().min(0).max(1).default(1),
});
export type Paint = z.infer<typeof PaintSchema>;

/** `inner` once per breakpoint, mobile first; a step that is not set follows the one below it. */
export const responsiveSchema = <T extends z.ZodType>(inner: T) => {
  const steps = Object.fromEntries(breakpointNames.filter((b) => b !== "base").map((b) => [b, inner.optional()]));
  return z.object({ base: inner, ...(steps as Record<Exclude<Breakpoint, "base">, z.ZodOptional<T>>) });
};

export const FontFaceFileSchema = z.object({
  /** Library URL (`/api/media/...`), or an absolute URL for bundled fonts. */
  src: z.string().min(1),
  /** Library asset behind `src`, so the file counts as used by the theme. */
  assetId: z.string().optional(),
  weight: z.union([z.number(), z.string()]).default(400),
  style: z.enum(["normal", "italic"]).default("normal"),
  format: z.enum(["woff2", "woff", "truetype", "opentype"]).default("woff2"),
});

export const FontSchema = z.object({
  id: slug,
  family: z.string().min(1),
  /** CSS fallback stack appended after the family. */
  fallback: z.string().default("system-ui, sans-serif"),
  source: z.enum(["system", "asset", "google"]).default("system"),
  files: z.array(FontFaceFileSchema).default([]),
  /** Weights the source provides. Requests snap to these so a missing weight can't break the font load. */
  weights: z.array(z.number().int().min(1).max(1000)).min(1).optional(),
});
export type Font = z.infer<typeof FontSchema>;

export const FontRoleSettingSchema = z.object({
  font: slug,
  weight: z.number().int().min(100).max(1000).default(400),
  /** Letter spacing in em. */
  tracking: z.number().min(-0.2).max(0.5).default(0),
  lineHeight: z.number().min(0.8).max(2.4).default(1.5),
  uppercase: z.boolean().default(false),
  /** Unset follows the text around it. */
  style: z.enum(["normal", "italic"]).optional(),
});

/** Type scale steps; 0 is body text. */
export const typeSteps = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7] as const;
export type TypeStep = (typeof typeSteps)[number];
const typeStepKeys = typeSteps.map(String) as [`${TypeStep}`, ...`${TypeStep}`[]];

/**
 * `fluid` (Utopia-style): each step interpolates min→max viewport.
 * `steps`: each step has an exact size in px from a breakpoint up; a step
 * without one keeps its fluid size. A step may carry its own line height, used
 * by blocks set in that step that do not choose one themselves.
 */
export const TypeScaleSchema = z.object({
  baseMin: z.number().min(10).max(28).default(16),
  baseMax: z.number().min(10).max(32).default(18),
  ratioMin: z.number().min(1).max(2).default(1.2),
  ratioMax: z.number().min(1).max(2).default(1.25),
  viewportMin: z.number().default(360),
  viewportMax: z.number().default(1280),
  mode: z.enum(["fluid", "steps"]).default("fluid"),
  steps: z.partialRecord(z.enum(typeStepKeys), responsiveSchema(z.number().min(6).max(400)).extend({ lineHeight: z.number().min(0.8).max(2.4).optional() })).default({}),
});
export type TypeScale = z.infer<typeof TypeScaleSchema>;

export const TypesetSchema = z.object({
  fonts: z.array(FontSchema).min(1),
  roles: z.object(
    Object.fromEntries(fontRoles.map((r) => [r, FontRoleSettingSchema])) as {
      [K in FontRole]: typeof FontRoleSettingSchema;
    },
  ),
  scale: TypeScaleSchema.default(TypeScaleSchema.parse({})),
});
export type Typeset = z.infer<typeof TypesetSchema>;

// ---------------------------------------------------------- space & shape ---

/** Named spacing steps (in space units) used by section chrome, the page frame and layout blocks. */
export const spaceSteps = {
  none: 0,
  "3xs": 1,
  "2xs": 2,
  xs: 3,
  sm: 4,
  md: 6,
  lg: 8,
  "lg-xl": 10,
  xl: 12,
  "2xl": 16,
  "2xl-3xl": 20,
  "3xl": 24,
  "4xl": 32,
} as const;
export type SpaceStep = keyof typeof spaceSteps;

export const SpaceScaleSchema = z.object({
  /** Base unit in px at the smallest/largest viewport. */
  unitMin: z.number().min(2).max(16).default(4),
  unitMax: z.number().min(2).max(20).default(6),
});

export const ShadowSchema = z.object({
  id: slug,
  name: z.string(),
  x: z.number().default(0),
  y: z.number().default(4),
  blur: z.number().min(0).default(12),
  spread: z.number().default(0),
  /** Palette token; `mix.alpha` controls strength. */
  color: RoleRefSchema.default({ token: "ink", mix: { alpha: 0.12 } }),
  /** Scheme colour used instead of `color`, so the shadow follows the section it is in. */
  paint: PaintSchema.nullable().default(null),
  /** Inner shadow: a 1px inset highlight is what sells a metal surface. */
  inset: z.boolean().default(false),
});
export type Shadow = z.infer<typeof ShadowSchema>;

/** A shadow behind letters. Its colour is a scheme role, so it follows the section it is used in. */
export const TextShadowSchema = z.object({
  id: slug,
  name: z.string(),
  x: z.number().min(-40).max(40).default(0),
  y: z.number().min(-40).max(40).default(1),
  blur: z.number().min(0).max(80).default(2),
  color: PaintSchema,
});
export type TextShadow = z.infer<typeof TextShadowSchema>;

export const ShapeSchema = z.object({
  /** Base radius in px; the scale is derived from it. */
  radius: z.number().min(0).max(48).default(8),
  borderWidth: z.number().min(0).max(8).default(1),
  shadows: z.array(ShadowSchema).default([]),
  textShadows: z.array(TextShadowSchema).default([]),
});
export type Shape = z.infer<typeof ShapeSchema>;

export const radiusSteps = ["none", "sm", "md", "lg", "xl", "full"] as const;
export type RadiusStep = (typeof radiusSteps)[number];

// ------------------------------------------------------------------ frame ---

/** A step of a theme scale, or an exact number of px where the scale has no match. */
const stepOrPx = <T extends z.ZodType>(step: T, max: number) =>
  z.union([z.strictObject({ step }), z.strictObject({ px: z.number().min(0).max(max) })]);
export const SpaceStepOrPx = stepOrPx(z.enum(Object.keys(spaceSteps) as [SpaceStep, ...SpaceStep[]]), 400);
export const RadiusStepOrPx = stepOrPx(z.enum(radiusSteps), 200);
export type SpaceStepOrPx = z.infer<typeof SpaceStepOrPx>;
export type RadiusStepOrPx = z.infer<typeof RadiusStepOrPx>;
export type LengthValue = SpaceStepOrPx | RadiusStepOrPx;
/** The theme scale a length takes its steps from. */
export type LengthScale = "gap" | "radius";

/**
 * How sections sit on the page: full-bleed bands, or cards on a canvas.
 * The defaults are a page of bands with nothing around it.
 */
export const FrameSchema = z.object({
  mode: z.enum(["bands", "cards"]).default("bands"),
  /** Scheme painted behind every section; empty is the default scheme. */
  canvasScheme: z.string().default(""),
  /** Surface preset painted over the canvas scheme; empty is none. */
  canvasSurface: z.string().default(""),
  /** Space between the viewport edge and the cards. */
  gutter: responsiveSchema(SpaceStepOrPx).default({ base: { step: "sm" } }),
  /** Space between two cards that follow each other. */
  gap: responsiveSchema(SpaceStepOrPx).default({ base: { step: "sm" } }),
  /** Corner radius of a card. */
  radius: responsiveSchema(RadiusStepOrPx).default({ base: { step: "xl" } }),
  /** Card shadow, an id from `shape.shadows`; empty is none. */
  shadow: z.string().default(""),
  /** Rounds the page itself; the viewport colour shows in the corners. */
  viewportRadius: responsiveSchema(RadiusStepOrPx).default({ base: { step: "none" } }),
  /** Palette token for the browser's own surfaces: theme-color, overscroll and the area behind the notch. */
  viewportColor: z.string().default(""),
  /** Palette tokens for selected text; null keeps the browser's colours. */
  selection: z.object({ background: slug, text: slug }).nullable().default(null),
  /** Palette tokens for the page scrollbar; null keeps the browser's colours. */
  scrollbar: z.object({ thumb: slug, track: slug }).nullable().default(null),
  /** Where short messages ("Copied") appear. */
  toast: z.enum(["bottom-start", "bottom-center", "top-center"]).default("bottom-center"),
});
export type Frame = z.infer<typeof FrameSchema>;

// ---------------------------------------------------------------- buttons ---

export const buttonStyleSizes = ["md", "xl", "2xl"] as const;
export type ButtonStyleSize = (typeof buttonStyleSizes)[number];

/**
 * A named visual recipe. Colours come from the scheme the button sits in
 * (primary/secondary/…), so the same "Chunky 3D" style looks right on a cream
 * section and a navy one without being redefined.
 */
export const ButtonStyleSchema = z.object({
  id: slug,
  name: z.string(),
  radius: z.enum(radiusSteps).default("md"),
  /** Fill of the primary emphasis: the primary colour, or a gradient. */
  fill: z.enum(["solid", "gradient"]).default("solid"),
  gradient: z
    .object({
      from: PaintSchema.default({ role: "primary", alpha: 1 }),
      to: PaintSchema.default({ role: "accent", alpha: 1 }),
      angle: z.number().min(0).max(360).default(180),
    })
    .default({ from: { role: "primary", alpha: 1 }, to: { role: "accent", alpha: 1 }, angle: 180 }),
  borderWidth: z.number().min(0).max(6).default(0),
  /** Null follows the emphasis. Soft, ghost and link never show a border. */
  borderColor: PaintSchema.nullable().default(null),
  /** Shadow preset id from `shape.shadows`, or none. */
  shadow: z.string().nullable().default(null),
  /** Shadow preset id while hovered; null leaves it to `hover`. */
  hoverShadow: z.string().nullable().default(null),
  /** Preset id from `shape.textShadows`, or none. */
  textShadow: z.string().nullable().default(null),
  fontRole: z.enum(fontRoles).default("body"),
  weight: z.number().int().min(100).max(1000).default(600),
  uppercase: z.boolean().default(false),
  tracking: z.number().default(0),
  /** Padding in space-scale steps; decimals fall between two steps. */
  paddingX: z.number().min(1).max(12).default(5),
  paddingY: z.number().min(1).max(8).default(3),
  /** Lowest height: `md` follows the padding, `xl` is 48 px and `2xl` is 56 px. */
  size: z.enum(buttonStyleSizes).default("md"),
  /** Strength of the primary colour behind a soft button. */
  softAlpha: z.number().min(0).max(1).default(0.18),
  hover: z.enum(["none", "darken", "lift", "press", "glow"]).default("darken"),
  /** Shrinks a little while held down. */
  press: z.boolean().default(false),
  /** `shine`: a highlight that travels round the edge of filled buttons. */
  effect: z.enum(["none", "shine"]).default("none"),
  shine: z
    .object({
      color: PaintSchema.default({ role: "onPrimary", alpha: 1 }),
      /** Width of the lit edge in em. */
      size: z.number().min(0.02).max(0.2).default(0.05),
      duration: z.number().int().min(500).max(20000).default(3000),
    })
    .default({ color: { role: "onPrimary", alpha: 1 }, size: 0.05, duration: 3000 }),
});
export type ButtonStyle = z.infer<typeof ButtonStyleSchema>;

export const buttonEmphases = ["primary", "secondary", "soft", "outline", "ghost", "link"] as const;
export type ButtonEmphasis = (typeof buttonEmphases)[number];

// ----------------------------------------------------------------- motion ---

export const entrancePresets = ["none", "fade", "rise", "scale", "blur", "mask", "slide", "slide-start", "slide-end"] as const;
export type EntrancePreset = (typeof entrancePresets)[number];

/** Named curves offered next to a free cubic-bezier input. */
export const easingPresets = {
  standard: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  gentle: "cubic-bezier(0.32, 0.72, 0, 1)",
  snappy: "cubic-bezier(0.5, 0, 0.1, 1)",
  linear: "linear",
  "ease-in-out": "cubic-bezier(0.65, 0, 0.35, 1)",
  overshoot: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

const ms = (max: number, d: number) => z.number().int().min(0).max(max).default(d);

/**
 * Page transition preset. The overlay covers the page on leave, holds until
 * the next page has painted and `minVisible` has passed, then uncovers.
 */
export const transitionBackgrounds = ["solid", "translucent", "radial"] as const;
export const transitionMoves = ["fade", "slide-up", "slide-down", "wipe", "circle", "doors"] as const;
export const transitionIcons = ["none", "mark", "logo"] as const;
export const iconMotions = ["none", "pulse", "rotate", "line", "dots"] as const;

export const TransitionSchema = z.object({
  id: slug,
  name: z.string().min(1),
  background: z.enum(transitionBackgrounds).default("solid"),
  color: PaintSchema.default({ role: "background", alpha: 1 }),
  /** Scheme the colour is read from; "" = the page's scheme (so it follows light and dark). */
  scheme: z.string().default(""),
  /** Backdrop blur for `translucent`, px. */
  blur: z.number().min(0).max(40).default(12),
  move: z.enum(transitionMoves).default("fade"),
  icon: z.enum(transitionIcons).default("none"),
  /** Icon size relative to 64px. */
  iconScale: z.number().min(0.25).max(4).default(1),
  iconRotation: z.number().min(-180).max(180).default(0),
  iconMotion: z.enum(iconMotions).default("pulse"),
  durationIn: ms(3000, 300),
  durationOut: ms(3000, 400),
  /** The overlay stays at least this long once fully covering (avoids a flash). */
  minVisible: ms(5000, 0),
  /** Empty = the theme easing. */
  easing: z.string().default(""),
});
export type Transition = z.infer<typeof TransitionSchema>;

export const builtInTransitions: z.input<typeof TransitionSchema>[] = [
  { id: "translucent", name: "Translucent veil", background: "translucent", color: { role: "background", alpha: 0.55 }, move: "fade", durationIn: 220, durationOut: 320 },
  { id: "icon", name: "Brand glow", background: "radial", color: { role: "primary", alpha: 1 }, move: "fade", icon: "mark", iconMotion: "pulse", durationIn: 300, durationOut: 450, minVisible: 400 },
  { id: "fullscreen", name: "Full cover", background: "solid", color: { role: "primary", alpha: 1 }, move: "slide-up", icon: "mark", iconMotion: "rotate", durationIn: 450, durationOut: 500, minVisible: 500, easing: easingPresets.gentle },
];

export const navMoves = ["slide", "fade", "scale", "circle"] as const;
export type NavMove = (typeof navMoves)[number];

/** Same shape as a block media value, so the studio media picker fills it. */
export const BrandAssetSchema = z.object({
  assetId: z.string().optional(),
  url: z.string().optional(),
  alt: z.string().default(""),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
export type BrandAsset = z.infer<typeof BrandAssetSchema>;

/**
 * First-visit intro: the brand on a full-screen cover that leaves on its own.
 * Rendered by the storefront inside the theme root; skipped under reduced
 * motion and when `profile` is "none". The plain cover is CSS only. Media,
 * links, another way to end or a brand exit make it staged (`introStaged`):
 * opening, cover, brand exit, reveal, run by `@qubo/blocks` `runtime/intro.ts`.
 */
export const introExits = ["fade", "lift", "doors"] as const;
export type IntroExit = (typeof introExits)[number];
/** `auto` shows the logo on light schemes and the inverse logo on dark ones. */
export const introIcons = ["auto", "logo", "logoInverse", "mark"] as const;
export const introFrequencies = ["session", "visit", "load"] as const;
/** What ends the opening stage of a staged intro. `timer` is `hold`, `interaction` a scroll, swipe, key or tap. */
export const introEnds = ["timer", "interaction", "media-end"] as const;
export type IntroEnd = (typeof introEnds)[number];
export const introBrandExits = ["none", "fly-up", "fade"] as const;
/** How the page comes in under the leaving cover. */
export const introContentEnters = ["none", "rise"] as const;
export const introPages = ["home", "all"] as const;
export const INTRO_MAX_LINKS = 8;

const introAsset = BrandAssetSchema.nullable().default(null);
const introMedia = z.object({
  video: introAsset,
  /** The same video in a second format (WebM next to MP4). */
  videoAlt: introAsset,
  /** Phones only, under 640px. */
  videoMobile: introAsset,
  videoMobileAlt: introAsset,
  poster: introAsset,
});
const introStages = z.object({
  /** The cover fades in over the media while the brand scales from `brandFrom` to `brandTo`. */
  coverMs: ms(5000, 800),
  brandFrom: z.number().min(0.25).max(4).default(1),
  brandTo: z.number().min(0.25).max(4).default(1),
  brandExit: z.enum(introBrandExits).default("none"),
  brandExitMs: ms(5000, 600),
});

export const IntroSchema = z.object({
  enabled: z.boolean().default(false),
  /** Scheme the cover is painted in; "" = the theme default. */
  scheme: z.string().default(""),
  /** Gradient preset id from `surfaces.gradients` over the scheme background; "" = none. */
  gradient: z.string().default(""),
  icon: z.enum(introIcons).default("logo"),
  /** Logo width relative to 200px. */
  iconScale: z.number().min(0.25).max(4).default(1),
  /** Scale the brand eases out to while the intro plays; 1 = still. */
  grow: z.number().min(1).max(1.5).default(1),
  /** A hairline in the accent colour draws through the centre before the exit. */
  seam: z.boolean().default(false),
  exit: z.enum(introExits).default("fade"),
  /** Time the brand stays on screen before the exit starts. In a staged intro, how long the `timer` end waits. */
  hold: ms(60000, 900),
  duration: ms(3000, 600),
  /** Empty = the theme easing. */
  easing: z.string().default(""),
  /**
   * `session` plays once per browser session, `visit` on every full page load,
   * `load` on arrival and on reload but not after a link inside the site or back/forward.
   */
  frequency: z.enum(introFrequencies).default("session"),
  media: introMedia.default(() => introMedia.parse({})),
  /** Quick links over the opening stage, in two rows. */
  links: z.array(z.object({ label: z.string().default(""), link: LinkSchema.default({ kind: "url", value: "" }) })).max(INTRO_MAX_LINKS).default([]),
  endOn: z.array(z.enum(introEnds)).default(["timer"]),
  stages: introStages.default(() => introStages.parse({})),
  contentEnter: z.enum(introContentEnters).default("none"),
  pages: z.enum(introPages).default("all"),
});
export type Intro = z.infer<typeof IntroSchema>;

/** Whether the intro runs in stages. False keeps the plain CSS cover. */
export function introStaged(i: Intro): boolean {
  const { video, videoAlt, videoMobile, videoMobileAlt, poster } = i.media;
  return Boolean(
    [video, videoAlt, videoMobile, videoMobileAlt, poster].some((a) => a?.url || a?.assetId) ||
      i.links.length ||
      i.endOn.length !== 1 ||
      i.endOn[0] !== "timer" ||
      i.stages.brandExit !== "none" ||
      i.stages.brandFrom !== 1 ||
      i.stages.brandTo !== 1 ||
      i.contentEnter !== "none",
  );
}

export const MotionSchema = z.object({
  profile: z.enum(["none", "subtle", "lively"]).default("subtle"),
  durationFast: z.number().min(0).max(2000).default(150),
  durationBase: z.number().min(0).max(4000).default(300),
  durationSlow: z.number().min(0).max(6000).default(600),
  easing: z.string().default("cubic-bezier(0.2, 0.8, 0.2, 1)"),
  entrance: z.enum(entrancePresets).default("fade"),
  /**
   * `""` none, `"native"` the browser's cross-document view transition (no
   * overlay, no JavaScript), otherwise a preset id.
   */
  transition: z.string().default(""),
  transitions: z.array(TransitionSchema).default(() => builtInTransitions.map((t) => TransitionSchema.parse(t))),
  /** Mobile menu, sheets and fullscreen navigation. Enter and exit are set separately. */
  nav: z
    .object({
      enter: z.enum(navMoves).default("slide"),
      exit: z.enum(navMoves).default("fade"),
      durationIn: ms(2000, 380),
      durationOut: ms(2000, 220),
    })
    .default({ enter: "slide", exit: "fade", durationIn: 380, durationOut: 220 }),
  intro: IntroSchema.default(() => IntroSchema.parse({})),
});
export type Motion = z.infer<typeof MotionSchema>;

// ------------------------------------------------------------------ brand ---

/**
 * A brand icon as SVG path data. Rendered as a CSS mask filled with
 * `currentColor`, so it recolours per scheme like the built-in icons.
 */
export const GlyphSchema = z.object({
  id: slug,
  name: z.string().min(1),
  viewBox: z.string().regex(/^-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+$/).default("0 0 24 24"),
  /** `d` attributes. Only path data is stored; no markup. */
  paths: z.array(z.string().regex(/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/)).min(1),
  /** Stroked outlines (like the built-in icons) or filled shapes. */
  style: z.enum(["stroke", "fill"]).default("stroke"),
  strokeWidth: z.number().min(0.25).max(4).default(1.5),
});
export type Glyph = z.infer<typeof GlyphSchema>;

export const BrandSchema = z.object({
  /** Full logo for light backgrounds. */
  logo: BrandAssetSchema.nullable().default(null),
  /** Logo for dark backgrounds; falls back to `logo`. */
  logoInverse: BrandAssetSchema.nullable().default(null),
  /** Square symbol: transitions, loading states, favicon fallback. */
  mark: BrandAssetSchema.nullable().default(null),
  favicon: BrandAssetSchema.nullable().default(null),
  /** The brand's own icons, used anywhere an icon is picked as `glyph:<id>`. */
  glyphs: z.array(GlyphSchema).default([]),
  /** Default social sharing image (1200x630). */
  ogImage: BrandAssetSchema.nullable().default(null),
  /** Guidance for copy, read by people and by the AI. */
  voice: z
    .object({
      tone: z.string().default(""),
      avoid: z.array(z.string()).default([]),
    })
    .default({ tone: "", avoid: [] }),
});
export type Brand = z.infer<typeof BrandSchema>;

// --------------------------------------------------------------- surfaces ---

/** `stripes` repeats the stops every `size` px along `angle`: hairline textures such as brushed metal, ruled paper, scanlines. */
export const gradientKinds = ["linear", "radial", "conic", "stripes"] as const;

export const GradientStopSchema = PaintSchema.extend({ at: z.number().min(0).max(100) });

export const GradientSchema = z.object({
  id: slug,
  name: z.string().min(1),
  kind: z.enum(gradientKinds).default("linear"),
  /** Degrees for linear/conic; ignored by radial. */
  angle: z.number().min(0).max(360).default(180),
  /** Radial centre, % of the box. */
  x: z.number().min(0).max(100).default(50),
  y: z.number().min(0).max(100).default(0),
  /** Period in px for `stripes`; stop positions are percentages of it. */
  size: z.number().min(2).max(64).default(4),
  stops: z.array(GradientStopSchema).min(2).max(6),
});
export type Gradient = z.infer<typeof GradientSchema>;

export const builtInGradients: z.input<typeof GradientSchema>[] = [
  { id: "glow", name: "Soft glow from above", kind: "radial", x: 50, y: 0, stops: [{ role: "primary", alpha: 0.22, at: 0 }, { role: "background", alpha: 0, at: 70 }] },
  { id: "fade-down", name: "Fade into the next section", kind: "linear", angle: 180, stops: [{ role: "background", alpha: 1, at: 0 }, { role: "backgroundAlt", alpha: 1, at: 100 }] },
  { id: "accent-wash", name: "Accent wash", kind: "linear", angle: 135, stops: [{ role: "accent", alpha: 0.16, at: 0 }, { role: "background", alpha: 0, at: 60 }] },
  { id: "brushed-lines", name: "Brushed lines", kind: "stripes", angle: 0, size: 3, stops: [{ role: "text", alpha: 0.05, at: 0 }, { role: "text", alpha: 0.05, at: 34 }, { role: "text", alpha: 0, at: 34 }, { role: "text", alpha: 0, at: 100 }] },
];

export const blendModes = ["normal", "overlay", "soft-light", "multiply", "screen"] as const;
export type BlendMode = (typeof blendModes)[number];

/** Where an art layer sits, same names as a block's anchor field. */
export const surfaceAnchors = ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"] as const;

const percent = z.number().min(0).max(100);
const layerBase = { opacity: z.number().min(0).max(1).default(1), blend: z.enum(blendModes).default("normal") };

/** Stops of a positioned radial: a scheme role at an alpha, so a spotlight recolours with its section. */
export const RadialStopSchema = z.object({ paint: PaintSchema, at: percent });

export const SurfaceLayerSchema = z.discriminatedUnion("kind", [
  /** A gradient of the theme, by id. */
  z.object({ kind: z.literal("gradient"), gradient: z.string().default(""), ...layerBase }),
  z.object({
    kind: z.literal("radial"),
    at: z.object({ x: percent, y: percent }).default({ x: 50, y: 50 }),
    shape: z.enum(["circle", "ellipse"]).default("circle"),
    /** Radii in % of the box, for an ellipse. A circle always reaches the farthest corner: its stops set how far it spreads. */
    size: z.union([z.literal("farthest-corner"), z.object({ x: z.number().min(1).max(200), y: z.number().min(1).max(200) })]).default("farthest-corner"),
    stops: z.array(RadialStopSchema).min(2).max(6),
    ...layerBase,
    /** What `at` and `size` measure. `page` is the full page on the canvas; inside a section it is the section. */
    attach: z.enum(["section", "page", "viewport"]).default("section"),
  }),
  /** Fractal noise. `frequency` counts in a drawing 800 units wide that is scaled to `tile` px. */
  z.object({ kind: z.literal("noise"), frequency: z.number().min(0.3).max(1.5).default(0.7), octaves: z.number().int().min(1).max(6).default(3), tile: z.number().int().min(64).max(1200).default(300), ...layerBase }),
  /** White specks. `density` dots per tile, `size` px is the radius of the largest. */
  z.object({ kind: z.literal("sparkle"), density: z.number().int().min(4).max(24).default(12), size: z.number().min(0.5).max(4).default(1), tile: z.number().int().min(64).max(600).default(200), ...layerBase }),
  z.object({
    kind: z.literal("art"),
    media: BrandAssetSchema.nullable().default(null),
    /** Replaces `media` from the `lg` breakpoint. */
    mediaWide: BrandAssetSchema.nullable().default(null),
    fit: z.enum(["cover", "stretch", "contain"]).default("cover"),
    position: z.enum(surfaceAnchors).default("center"),
    flip: z.enum(["none", "x", "y", "both"]).default("none"),
    /** Lowest height in px, so the art is not squeezed on a low section. It grows from the edge the position names. */
    minHeight: responsiveSchema(z.number().int().min(0).max(2000)).optional(),
    ...layerBase,
    /** Show the art in the top or bottom half only. */
    clipTo: z.enum(["full", "top", "bottom"]).default("full"),
  }),
]);
export type SurfaceLayer = z.infer<typeof SurfaceLayerSchema>;
export type SurfaceLayerKind = SurfaceLayer["kind"];
export const surfaceLayerKinds = ["gradient", "radial", "noise", "sparkle", "art"] as const satisfies readonly SurfaceLayerKind[];
export const MAX_SURFACE_LAYERS = 6;

/** Layers painted over a background, bottom to top. */
export const SurfaceSchema = z.object({
  id: slug,
  name: z.string().min(1),
  layers: z.array(SurfaceLayerSchema).max(MAX_SURFACE_LAYERS).default([]),
});
export type Surface = z.infer<typeof SurfaceSchema>;

type SurfaceInput = z.input<typeof SurfaceSchema>;
type LayerInput = SurfaceInput["layers"] extends (infer L)[] | undefined ? L : never;

/** A soft pool of light: one role from `alpha` to nothing at `end` %. */
const highlight = (role: Role, x: number, y: number, w: number, h: number, alpha: number, end: number, opacity: number): LayerInput => ({
  kind: "radial",
  at: { x, y },
  shape: "ellipse",
  size: { x: w, y: h },
  stops: [{ paint: { role, alpha }, at: 0 }, { paint: { role, alpha: 0 }, at: end }],
  opacity,
  blend: "soft-light",
});

export const builtInSurfaces: SurfaceInput[] = [
  {
    id: "grain-fine",
    name: "Fine grain",
    layers: [
      { kind: "noise", frequency: 1.5, octaves: 6, tile: 250, opacity: 0.35, blend: "overlay" },
      highlight("heading", 25, 25, 70, 45, 0.45, 50, 0.3),
      highlight("heading", 70, 15, 55, 35, 0.35, 45, 0.3),
      highlight("heading", 45, 75, 45, 30, 0.25, 40, 0.3),
      highlight("heading", 80, 60, 40, 25, 0.2, 35, 0.3),
    ],
  },
  {
    id: "grain-sand",
    name: "Sand grain",
    layers: [
      { kind: "noise", frequency: 0.5, octaves: 3, tile: 300, opacity: 0.22, blend: "overlay" },
      { kind: "sparkle", density: 12, size: 1, tile: 200, opacity: 0.5, blend: "soft-light" },
      highlight("heading", 30, 25, 60, 40, 0.25, 50, 0.5),
      highlight("heading", 70, 70, 50, 35, 0.2, 45, 0.5),
    ],
  },
  {
    // Light from above in the ground's own colour, which soft-light brightens on a light card.
    id: "grain-card",
    name: "Card grain",
    layers: [{ kind: "noise", frequency: 0.3, octaves: 3, tile: 800, opacity: 0.2, blend: "overlay" }, highlight("background", 50, 0, 100, 60, 0.5, 60, 0.25)],
  },
  {
    id: "spotlight",
    name: "Spotlight",
    layers: [{ kind: "radial", at: { x: 50, y: 35 }, stops: [{ paint: { role: "accent", alpha: 0.5 }, at: 0 }, { paint: { role: "accent", alpha: 0 }, at: 70 }], attach: "page" }],
  },
  {
    id: "spotlight-center",
    name: "Spotlight, centred",
    layers: [{ kind: "radial", at: { x: 50, y: 50 }, stops: [{ paint: { role: "accent", alpha: 0.5 }, at: 0 }, { paint: { role: "accent", alpha: 0 }, at: 70 }] }],
  },
];

export const SurfacesSchema = z.object({
  gradients: z.array(GradientSchema).default(() => builtInGradients.map((g) => GradientSchema.parse(g))),
  presets: z.array(SurfaceSchema).default(() => builtInSurfaces.map((s) => SurfaceSchema.parse(s))),
});
export type Surfaces = z.infer<typeof SurfacesSchema>;

// ------------------------------------------------------------------ decor ---

/** Ways to mark words inside a heading; applied to character ranges per locale. */
export const decorKinds = ["color", "underline", "squiggle", "stroke", "box", "circle", "marker", "gradient", "italic"] as const;
export type DecorKind = (typeof decorKinds)[number];

export const DecorSchema = z.object({
  id: slug,
  name: z.string().min(1),
  kind: z.enum(decorKinds),
  color: PaintSchema.default({ role: "accentText", alpha: 1 }),
  /** Line weight in px (underline, squiggle, box, circle). */
  thickness: z.number().min(1).max(16).default(3),
  /** Also paint the words themselves in `color`. */
  tintText: z.boolean().default(false),
  /** Draw the mark in when the heading scrolls into view. */
  animate: z.boolean().default(true),
});
export type Decor = z.infer<typeof DecorSchema>;

export const builtInDecor: z.input<typeof DecorSchema>[] = [
  { id: "accent", name: "Accent colour", kind: "color", animate: false },
  { id: "squiggle", name: "Squiggle", kind: "squiggle", thickness: 3 },
  { id: "brush", name: "Brush stroke", kind: "stroke", color: { role: "accent", alpha: 0.85 } },
  { id: "box", name: "Box", kind: "box", thickness: 2 },
  { id: "circle", name: "Hand-drawn circle", kind: "circle", thickness: 3 },
  { id: "marker", name: "Marker", kind: "marker", color: { role: "accent", alpha: 0.35 } },
  { id: "underline", name: "Underline", kind: "underline", thickness: 4 },
  { id: "gradient", name: "Gradient fill", kind: "gradient", color: { role: "primary", alpha: 1 } },
  { id: "italic", name: "Italic", kind: "italic", animate: false },
];

// ---------------------------------------------------------------- effects ---

export const effectKinds = ["snow", "particles", "aurora", "grain"] as const;
export type EffectKind = (typeof effectKinds)[number];

export const EffectSchema = z.object({
  id: slug,
  name: z.string().min(1),
  kind: z.enum(effectKinds),
  color: PaintSchema.default({ role: "text", alpha: 0.8 }),
  /** 1..100, particles per 100k px² for snow/particles. */
  density: z.number().min(1).max(100).default(30),
  speed: z.number().min(0.1).max(4).default(1),
  /** Particle size multiplier. */
  size: z.number().min(0.25).max(4).default(1),
});
export type Effect = z.infer<typeof EffectSchema>;

export const builtInEffects: z.input<typeof EffectSchema>[] = [
  { id: "first-snow", name: "First snow", kind: "snow", color: { role: "background", alpha: 0.9 }, density: 25, speed: 0.8 },
  { id: "drift", name: "Slow drift", kind: "particles", color: { role: "accentText", alpha: 0.5 }, density: 12, speed: 0.5 },
  { id: "northern-light", name: "Northern light", kind: "aurora", color: { role: "accent", alpha: 0.35 }, speed: 0.6 },
  { id: "film-grain", name: "Film grain", kind: "grain", color: { role: "text", alpha: 0.08 } },
];

export const EffectsSchema = z.object({
  presets: z.array(EffectSchema).default(() => builtInEffects.map((e) => EffectSchema.parse(e))),
  /** Site-wide effect id over every page; pages and sections can override. */
  active: z.string().default(""),
  /** Only run the site-wide effect between these dates (MM-DD, wraps the new year). */
  schedule: z
    .object({ enabled: z.boolean().default(false), from: z.string().regex(/^\d{2}-\d{2}$/).default("12-01"), to: z.string().regex(/^\d{2}-\d{2}$/).default("01-06") })
    .default({ enabled: false, from: "12-01", to: "01-06" }),
});
export type Effects = z.infer<typeof EffectsSchema>;

// ------------------------------------------------------------------- kits ---

/**
 * A section kit the theme turns on: an art-directed block family with its own
 * stylesheet (see `@qubo/blocks` kits). `assets` fill the kit's image
 * variables, keyed by the names the kit declares.
 */
export const KitRefSchema = z.object({
  id: slug,
  assets: z.record(z.string(), BrandAssetSchema).default({}),
});
export type KitRef = z.infer<typeof KitRefSchema>;

// ------------------------------------------------------------------ theme ---

export const FlavorRefSchema = z.object({
  id: slug.default("fancy"),
  options: z.record(z.string(), z.unknown()).default({}),
});

export const ThemeSchema = z.object({
  schemaVersion: z.literal(THEME_SCHEMA_VERSION).default(THEME_SCHEMA_VERSION),
  id: slug,
  name: z.string().min(1),
  description: z.string().default(""),
  modeStrategy: z.enum(modeStrategies).default("light"),
  /** Dual themes only: the mode a first-time visitor sees. A visitor's own choice (header toggle) wins. */
  defaultMode: z.enum(defaultModes).default("system"),
  palette: z.array(PaletteTokenSchema).min(1),
  schemes: z.array(SchemeSchema).min(1),
  /** Scheme applied to the page body when a section doesn't pick one. */
  defaultScheme: slug,
  typeset: TypesetSchema,
  space: SpaceScaleSchema.default(SpaceScaleSchema.parse({})),
  shape: ShapeSchema.default(ShapeSchema.parse({})),
  frame: FrameSchema.default(() => FrameSchema.parse({})),
  buttons: z.array(ButtonStyleSchema).min(1),
  defaultButton: slug,
  motion: MotionSchema.default(() => MotionSchema.parse({})),
  brand: BrandSchema.default(() => BrandSchema.parse({})),
  surfaces: SurfacesSchema.default(() => SurfacesSchema.parse({})),
  decor: z.array(DecorSchema).default(() => builtInDecor.map((d) => DecorSchema.parse(d))),
  effects: EffectsSchema.default(() => EffectsSchema.parse({})),
  flavor: FlavorRefSchema.default(FlavorRefSchema.parse({})),
  kits: z.array(KitRefSchema).default([]),
});
export type Theme = z.infer<typeof ThemeSchema>;
export type ThemeInput = z.input<typeof ThemeSchema>;

export function defineTheme(input: ThemeInput): Theme {
  return ThemeSchema.parse(input);
}

export type SchemeInput = z.input<typeof SchemeSchema>;
