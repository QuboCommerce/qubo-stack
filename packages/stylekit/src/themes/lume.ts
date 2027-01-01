import { builtInGradients, builtInSurfaces, builtInTransitions, defineTheme, type SchemeInput, type ThemeInput } from "../schema";

type SurfaceInput = NonNullable<NonNullable<ThemeInput["surfaces"]>["presets"]>[number];

/**
 * Slots for the wave artwork, by surface id. The site script fills them with the uploaded SVGs.
 * The artwork is drawn for the top edge, so the bottom one is the same drawing turned round.
 */
const waveOpacity = { subtle: 0.25, medium: 0.3, full: 0.4 } as const;
const waves: SurfaceInput[] = (["subtle", "medium", "full"] as const).flatMap((level) =>
  (["top", "bottom", "both"] as const).map((side) => ({
    id: `waves-${level}-${side}`,
    name: `Waves, ${level}, ${side === "both" ? "top and bottom" : side}`,
    layers: [{ kind: "art" as const, fit: "stretch" as const, opacity: waveOpacity[level], ...(side === "bottom" ? { flip: "both" as const } : {}) }],
  })),
);

const builtInLayers = (id: string) => builtInSurfaces.find((s) => s.id === id)?.layers ?? [];

/** The brown page behind the cards. Buttons on it carry cream labels. */
const onCanvas: NonNullable<SchemeInput["light"]> = {
  background: "brand-brown",
  backgroundAlt: "text-brown",
  surface: "text-brown",
  onSurface: "cream",
  text: "cream",
  textMuted: { token: "cream", mix: { alpha: 0.8 } },
  heading: "cream",
  primary: "warm-brown",
  onPrimary: "cream",
  secondary: "warm-taupe",
  onSecondary: { token: "text-brown", mix: { lightness: -0.25 } },
  accent: "warm-brown",
  onAccent: "cream",
  link: "cream",
  border: { token: "cream", mix: { alpha: 0.2 } },
  focusRing: "cream",
};

const onCard: NonNullable<SchemeInput["light"]> = {
  background: "cream",
  backgroundAlt: "warm-beige",
  surface: { token: "cream", mix: { lightness: 0.02 } },
  onSurface: "text-brown",
  text: "text-brown",
  textMuted: { token: "text-brown", mix: { alpha: 0.85 } },
  heading: "text-brown",
  primary: "medium-brown",
  onPrimary: "cream",
  secondary: "warm-taupe",
  onSecondary: { token: "text-brown", mix: { lightness: -0.25 } },
  accent: "warm-brown",
  onAccent: "cream",
  link: "text-brown",
  border: { token: "warm-taupe", mix: { alpha: 0.4 } },
  focusRing: "warm-brown",
};

/**
 * Lumé Laser: cream cards on a warm brown page with fine sand grain and one soft
 * light. TT Ramillas headings, Montserrat text, taupe to brown buttons with a
 * travelling highlight.
 *
 * Fonts, wave artwork, logos and the intro videos are customer files. They are
 * empty here and `scripts/sites/lume` fills them.
 */
export const lumeTheme = defineTheme({
  id: "lume",
  name: "Lumé Laser",
  description: "Cream cards on a warm brown page with sand grain, soft waves and an elegant serif.",
  modeStrategy: "light",
  palette: [
    { id: "cream", name: "Cream", group: "brand", locked: true, value: "#FAF1E2", description: "Cards, and text on brown." },
    { id: "brand-brown", name: "Brand brown", group: "brand", locked: true, value: "#574B42", description: "The page behind the cards." },
    { id: "text-brown", name: "Text brown", group: "neutral", value: "#5C4A3D", description: "Headings and text on cream." },
    { id: "medium-brown", name: "Medium brown", group: "neutral", value: "#8A6B5A", description: "Plain buttons on cream." },
    { id: "warm-brown", name: "Warm brown", group: "brand", value: "#A27960", description: "The spotlight, the dark end of the button gradient, selected text." },
    { id: "warm-taupe", name: "Warm taupe", group: "accent", value: "#B4927F", description: "The light end of the button gradient, borders on cream." },
    { id: "soft-taupe", name: "Soft taupe", group: "neutral", value: "#C4B5A8", description: "Glow behind buttons, the scrollbar track." },
    { id: "warm-beige", name: "Warm beige", group: "neutral", value: "#D6CBBF", description: "Beige cards and the bottom of the menu sheet." },
    { id: "cream-white", name: "Cream white", group: "neutral", value: "#CCBCA9", description: "Browser bars and the corners of the page on phones." },
    { id: "terracotta", name: "Terracotta", group: "accent", value: "#B74B42", description: "Small warnings and marks. Used rarely." },
  ],
  schemes: [
    { id: "cream", name: "Cream card", description: "Default for cards.", light: onCard },
    {
      id: "beige",
      name: "Beige card",
      description: "A quieter card between two cream ones.",
      light: { ...onCard, background: "warm-beige", backgroundAlt: "cream", surface: "cream", textMuted: "text-brown", border: { token: "medium-brown", mix: { alpha: 0.4 } }, focusRing: "medium-brown" },
    },
    { id: "canvas", name: "Brown canvas", description: "The page itself, and sections that sit on it without a card.", light: onCanvas },
    { id: "header", name: "Header on canvas", description: "Brown canvas with cream buttons.", light: { ...onCanvas, primary: "cream", onPrimary: "warm-brown" } },
  ],
  defaultScheme: "cream",
  typeset: {
    fonts: [
      { id: "tt-ramillas", family: "TT Ramillas", fallback: "Georgia, serif", source: "asset", weights: [200, 300, 400, 500, 700, 800, 900] },
      { id: "montserrat", family: "Montserrat", fallback: "Arial, sans-serif", source: "google", weights: [400, 500, 600, 700] },
    ],
    roles: {
      display: { font: "tt-ramillas", weight: 500, lineHeight: 1.1 },
      heading: { font: "tt-ramillas", weight: 500, lineHeight: 1.2 },
      body: { font: "montserrat", weight: 400, lineHeight: 1.5 },
      accent: { font: "montserrat", weight: 500, lineHeight: 1.4 },
      mono: { font: "montserrat", weight: 400 },
    },
    scale: {
      mode: "steps",
      steps: {
        "-2": { base: 12 },
        "-1": { base: 14 },
        "0": { base: 16 },
        "1": { base: 18 },
        "2": { base: 20 },
        "3": { base: 24 },
        "4": { base: 30 },
        "5": { base: 36 },
        "6": { base: 48 },
        "7": { base: 48, md: 60 },
      },
    },
  },
  space: { unitMin: 4, unitMax: 4 },
  shape: {
    radius: 16,
    borderWidth: 1,
    shadows: [
      { id: "lg", name: "Card", y: 10, blur: 15, spread: -3, color: { token: "text-brown", mix: { lightness: -0.4, alpha: 0.12 } } },
      { id: "xl", name: "Raised", y: 20, blur: 25, spread: -5, color: { token: "text-brown", mix: { lightness: -0.4, alpha: 0.12 } } },
      { id: "glow", name: "Warm glow", x: 6, y: 8, blur: 24, color: { token: "soft-taupe", mix: { lightness: 0.03, chroma: 1.5, alpha: 0.9 } } },
      { id: "glow-hover", name: "Warm glow, closer", x: 4, y: 8, blur: 18, color: { token: "soft-taupe", mix: { lightness: 0.03, chroma: 1.5, alpha: 0.7 } } },
      { id: "lift", name: "Floating button", y: 4, blur: 20, color: { token: "warm-brown", mix: { alpha: 0.35 } } },
      { id: "md", name: "Small button", y: 4, blur: 6, spread: -1, color: { token: "text-brown", mix: { lightness: -0.4, alpha: 0.14 } } },
    ],
    // `onSecondary` is the one role that is near black on every scheme.
    textShadows: [
      { id: "soft", name: "Soft", x: 2, y: 1, blur: 1, color: { role: "onSecondary", alpha: 0.15 } },
      { id: "softer", name: "Softer", x: 2, y: 1, blur: 1, color: { role: "onSecondary", alpha: 0.1 } },
      { id: "deep", name: "Deep", x: 2, y: 2, blur: 8, color: { role: "onSecondary", alpha: 0.28 } },
      { id: "nav", name: "Navigation", x: 2, y: 2, blur: 2, color: { role: "onSecondary", alpha: 0.18 } },
    ],
  },
  frame: {
    mode: "cards",
    canvasScheme: "canvas",
    canvasSurface: "lume-canvas",
    gutter: { base: { px: 0 }, sm: { px: 40 }, lg: { px: 72 }, xl: { px: 96 }, "2xl": { px: 128 } },
    gap: { base: { step: "lg" }, md: { step: "2xl" } },
    radius: { base: { step: "lg" }, lg: { px: 32 } },
    shadow: "lg",
    viewportRadius: { base: { px: 32 }, sm: { px: 0 } },
    viewportColor: "cream-white",
    selection: { background: "warm-brown", text: "cream" },
    scrollbar: { thumb: "warm-brown", track: "soft-taupe" },
    toast: "top-center",
  },
  buttons: [
    {
      id: "shine",
      name: "Shine",
      radius: "md",
      fill: "gradient",
      gradient: { from: { role: "secondary", alpha: 1 }, to: { role: "accent", alpha: 1 }, angle: 90 },
      shadow: "glow",
      hoverShadow: "glow-hover",
      weight: 500,
      paddingX: 6,
      paddingY: 3,
      hover: "none",
      press: true,
      effect: "shine",
      shine: { color: { role: "onPrimary", alpha: 1 }, size: 0.08, duration: 4000 },
    },
    { id: "solid", name: "Solid", radius: "md", weight: 500, shadow: "md", paddingX: 6, paddingY: 3, hover: "darken" },
    { id: "outline", name: "Outline", radius: "md", weight: 500, borderWidth: 1.7, paddingX: 6, paddingY: 3, hover: "darken" },
    { id: "plain", name: "Plain", radius: "md", weight: 500, paddingX: 6, paddingY: 3, hover: "darken" },
    { id: "header", name: "Header button", radius: "md", weight: 500, shadow: "md", paddingX: 6, paddingY: 3, hover: "darken", press: true },
    { id: "round", name: "Round", radius: "full", fill: "gradient", gradient: { from: { role: "secondary", alpha: 1 }, to: { role: "accent", alpha: 1 }, angle: 135 }, borderWidth: 1, borderColor: { role: "onPrimary", alpha: 0.2 }, shadow: "lift", weight: 500, hover: "lift", press: true },
  ],
  defaultButton: "shine",
  motion: {
    profile: "subtle",
    entrance: "rise",
    durationFast: 200,
    durationBase: 400,
    durationSlow: 600,
    transition: "cream-veil",
    transitions: [
      ...builtInTransitions,
      { id: "cream-veil", name: "Cream veil", background: "solid", color: { role: "background", alpha: 1 }, scheme: "cream", move: "fade", icon: "logo", iconScale: 1.5, iconMotion: "pulse", durationIn: 300, durationOut: 400, minVisible: 200 },
    ],
    nav: { enter: "slide", exit: "slide", durationIn: 500, durationOut: 300 },
    intro: {
      enabled: true,
      scheme: "cream",
      gradient: "cream-morning",
      icon: "logo",
      exit: "fade",
      duration: 500,
      frequency: "load",
      endOn: ["interaction", "media-end"],
      stages: { coverMs: 800, brandFrom: 1.5, brandTo: 2, brandExit: "fly-up", brandExitMs: 600 },
      contentEnter: "rise",
      pages: "home",
    },
  },
  brand: {
    voice: {
      tone: "Warm and calm. Informal Belgian Dutch, short sentences, honest about what a treatment feels like and how many sessions it takes.",
      avoid: [],
    },
  },
  surfaces: {
    gradients: [
      ...builtInGradients,
      { id: "cream-morning", name: "Cream to sand", kind: "linear", angle: 135, stops: [{ role: "background", alpha: 1, at: 0 }, { role: "backgroundAlt", alpha: 0.35, at: 100 }] },
      { id: "sheet", name: "See-through cream to beige", kind: "linear", angle: 180, stops: [{ role: "background", alpha: 0.85, at: 0 }, { role: "background", alpha: 0.85, at: 65 }, { role: "backgroundAlt", alpha: 0.9, at: 100 }] },
    ],
    presets: [
      ...builtInSurfaces,
      { id: "lume-canvas", name: "Lumé canvas", layers: builtInLayers("grain-sand") },
      ...waves,
      { id: "spot-top-right", name: "Light in the top right", layers: [{ kind: "radial", at: { x: 100, y: 0 }, stops: [{ paint: { role: "accent", alpha: 0.15 }, at: 0 }, { paint: { role: "accent", alpha: 0 }, at: 70 }] }] },
      { id: "spot-bottom-left", name: "Light in the bottom left", layers: [{ kind: "radial", at: { x: 0, y: 100 }, stops: [{ paint: { role: "accent", alpha: 0.15 }, at: 0 }, { paint: { role: "accent", alpha: 0 }, at: 70 }] }] },
      { id: "card-grain", name: "Lumé card grain", layers: builtInLayers("grain-card") },
      { id: "sheet", name: "Menu sheet", layers: [{ kind: "gradient", gradient: "sheet" }, { kind: "art", fit: "stretch", opacity: waveOpacity.subtle }] },
    ],
  },
  flavor: { id: "fancy" },
});
