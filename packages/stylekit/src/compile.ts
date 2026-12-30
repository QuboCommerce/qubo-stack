import { breakpointNames, breakpoints, perBreakpoint, type Breakpoint } from "./breakpoints";
import { formatOklch, parseColor } from "./color";
import {
  activeModes,
  normalizeRef,
  resolveRoleColor,
  resolveRoleRef,
  roleMapFor,
  tokenHex,
  type NormalizedRef,
} from "./resolve";
import type { ButtonStyle, ColorMix, Decor, Effect, Frame, Glyph, Gradient, Mode, Paint, RadiusStep, RadiusStepOrPx, Role, Scheme, SpaceStep, SpaceStepOrPx, SurfaceLayer, Theme } from "./schema";
import { fontRoles, FrameSchema, radiusSteps, roles, spaceSteps } from "./schema";

export const CSS_PREFIX = "qb";

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const roleVar = (role: Role) => `--${CSS_PREFIX}-${kebab(role)}`;
export const tokenVar = (id: string) => `--${CSS_PREFIX}-color-${id}`;

/** Type scale steps; 0 is body text. */
export const typeSteps = [-2, -1, 0, 1, 2, 3, 4, 5, 6] as const;
export type TypeStep = (typeof typeSteps)[number];
export const typeStepVar = (step: number) => `--${CSS_PREFIX}-step-${step < 0 ? `n${-step}` : step}`;

const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

/** `clamp()` that interpolates linearly between two viewport widths. */
export function fluid(minPx: number, maxPx: number, vMin: number, vMax: number): string {
  if (Math.abs(maxPx - minPx) < 0.01) return `${round(minPx / 16)}rem`;
  const slope = (maxPx - minPx) / (vMax - vMin);
  const intercept = minPx - slope * vMin;
  const lo = Math.min(minPx, maxPx);
  const hi = Math.max(minPx, maxPx);
  return `clamp(${round(lo / 16)}rem, ${round(intercept / 16)}rem + ${round(slope * 100, 3)}vw, ${round(hi / 16)}rem)`;
}

function colorExpression(base: string, mix?: ColorMix): string {
  if (!mix || (mix.lightness === undefined && mix.chroma === undefined && mix.alpha === undefined)) {
    return base;
  }
  const l = mix.lightness ? `calc(l ${mix.lightness < 0 ? "-" : "+"} ${Math.abs(mix.lightness)})` : "l";
  const c = mix.chroma !== undefined && mix.chroma !== 1 ? `calc(c * ${mix.chroma})` : "c";
  const a = mix.alpha !== undefined && mix.alpha !== 1 ? ` / ${mix.alpha}` : "";
  return `oklch(from ${base} ${l} ${c} h${a})`;
}

const refExpression = (ref: NormalizedRef) => colorExpression(`var(${tokenVar(ref.token)})`, ref.mix);

/**
 * A scheme role at an alpha. Only valid inside a rule on the painted element:
 * role vars change per scheme, so a root-level custom property would freeze
 * the root scheme's colour.
 */
export function paintExpression(paint: Paint): string {
  const base = `var(${roleVar(paint.role)})`;
  return paint.alpha >= 1 ? base : `oklch(from ${base} l c h / ${round(paint.alpha, 3)})`;
}

export function gradientExpression(g: Gradient): string {
  if (g.kind === "stripes") {
    const px = g.stops.map((s) => `${paintExpression(s)} ${round((s.at / 100) * g.size, 2)}px`).join(", ");
    return `repeating-linear-gradient(${g.angle}deg, ${px})`;
  }
  const stops = g.stops.map((s) => `${paintExpression(s)} ${s.at}%`).join(", ");
  if (g.kind === "radial") return `radial-gradient(circle at ${g.x}% ${g.y}%, ${stops})`;
  if (g.kind === "conic") return `conic-gradient(from ${g.angle}deg at ${g.x}% ${g.y}%, ${stops})`;
  return `linear-gradient(${g.angle}deg, ${stops})`;
}

const NOISE_BOX = 800;

function noiseUrl(frequency: number, octaves: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${NOISE_BOX} ${NOISE_BOX}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${round(frequency)}" numOctaves="${octaves}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Dots spread evenly by the plastic-number sequence: the same preset always draws the same field. */
function sparkleImage(density: number, size: number): string {
  return Array.from({ length: density }, (_, i) => {
    const x = round(((0.5 + (i + 1) * 0.7548776662) % 1) * 100, 1);
    const y = round(((0.5 + (i + 1) * 0.569840291) % 1) * 100, 1);
    return `radial-gradient(circle ${round(size * [1, 0.8, 0.5][i % 3]!, 2)}px at ${x}% ${y}%, rgb(255 255 255 / ${round(0.9 - (i % 5) * 0.05, 2)}), transparent)`;
  }).join(", ");
}

/** A media URL inside `url("")`, with nothing left that could close the string or the style tag. */
const cssUrl = (url: string) => `url("${url.replace(/["\\<>\s]/g, (c) => encodeURIComponent(c))}")`;

const artFlip = { none: "", x: "scaleX(-1)", y: "scaleY(-1)", both: "scale(-1)" } as const;

/** Declarations of one surface layer. Like `paintExpression`, only valid on the painted element. */
function layerDeclarations(theme: Theme, l: SurfaceLayer): string[] {
  const d: string[] = [];
  if (l.kind === "gradient") {
    const g = theme.surfaces.gradients.find((x) => x.id === l.gradient);
    if (!g) return [];
    d.push(`background-image: ${gradientExpression(g)};`);
  } else if (l.kind === "radial") {
    const size = l.shape === "ellipse" && l.size !== "farthest-corner" ? `${l.size.x}% ${l.size.y}%` : "farthest-corner";
    // Role colours are oklch, which would blend the stops in oklab; design tools and plain CSS blend in sRGB.
    const stops = l.stops.map((s) => `${paintExpression(s.paint)} ${s.at}%`).join(", ");
    d.push(`background-image: radial-gradient(${l.shape} ${size} at ${l.at.x}% ${l.at.y}% in srgb, ${stops});`);
    if (l.attach === "viewport") d.push("background-attachment: fixed;");
  } else if (l.kind === "noise") {
    d.push(`background-image: ${noiseUrl(l.frequency, l.octaves)};`, `background-size: ${l.tile}px;`);
  } else if (l.kind === "sparkle") {
    d.push(`background-image: ${sparkleImage(l.density, l.size)};`, `background-size: ${l.tile}px ${l.tile}px;`);
  } else {
    const src = l.media?.url || l.mediaWide?.url;
    if (!src) return [];
    d.push(
      `background: ${cssUrl(src)} ${l.position.replace("-", " ")} / ${l.fit === "stretch" ? "100% 100%" : l.fit} no-repeat;`,
      ...(artFlip[l.flip] ? [`transform: ${artFlip[l.flip]};`] : []),
    );
    if (l.clipTo !== "full") {
      // The clip is flipped along with the art, so it starts from the other side.
      const top = (l.clipTo === "top") !== (l.flip === "y" || l.flip === "both");
      d.push(`clip-path: inset(${top ? "0 0 50%" : "50% 0 0"});`);
    }
  }
  if (l.opacity < 1) d.push(`opacity: ${round(l.opacity, 3)};`);
  if (l.blend !== "normal") d.push(`mix-blend-mode: ${l.blend};`);
  return d;
}

function surfaceRules(theme: Theme): string[] {
  return theme.surfaces.presets.flatMap((s) =>
    s.layers.flatMap((l, i) => {
      const selector = `[data-theme="${theme.id}"] [data-surface="${s.id}"][data-layer="${i}"]`;
      const wide = l.kind === "art" && l.media?.url && l.mediaWide?.url;
      return [
        block(selector, layerDeclarations(theme, l)),
        wide ? `@media (min-width: ${breakpoints.lg}px) { ${selector} { background-image: ${cssUrl(wide)}; } }` : "",
      ];
    }),
  );
}

function decorDeclarations(d: Decor): string[] {
  return [
    `--${CSS_PREFIX}-decor-color: ${paintExpression(d.color)};`,
    `--${CSS_PREFIX}-decor-thickness: ${d.thickness}px;`,
    ...(d.tintText ? [`color: ${paintExpression(d.color)};`] : []),
  ];
}

function effectDeclarations(e: Effect): string[] {
  return [
    `--${CSS_PREFIX}-effect-color: ${paintExpression({ role: e.color.role, alpha: 1 })};`,
    `--${CSS_PREFIX}-effect-alpha: ${e.color.alpha};`,
    `--${CSS_PREFIX}-effect-speed: ${e.speed};`,
    `--${CSS_PREFIX}-effect-density: ${e.density};`,
    `--${CSS_PREFIX}-effect-size: ${e.size};`,
  ];
}

/**
 * Surface tone of a scheme in a mode, as switches blocks can read without
 * knowing the palette: `--qb-on-light` / `--qb-on-dark` are `display` values
 * (show art made for that tone, hide the other) and `--qb-blend-plate` is the
 * light plate white-keyed packshots multiply against on dark grounds.
 * `--qb-glow` is the centre of the soft light set behind cut-out packshots:
 * near white on light grounds, a raised tint of the ground on dark ones.
 */
function toneDeclarations(theme: Theme, scheme: Scheme, mode: Mode): string[] {
  const bg = resolveRoleColor(theme, scheme, mode, "background");
  const dark = bg ? bg.l < 0.55 : mode === "dark";
  return [
    `--${CSS_PREFIX}-tone: ${dark ? "dark" : "light"};`,
    `--${CSS_PREFIX}-on-light: ${dark ? "none" : "block"};`,
    `--${CSS_PREFIX}-on-dark: ${dark ? "block" : "none"};`,
    `--${CSS_PREFIX}-blend-plate: ${dark ? `color-mix(in oklch, var(${roleVar("heading")}) 86%, var(${roleVar("background")}))` : "transparent"};`,
    `--${CSS_PREFIX}-glow: ${dark ? `color-mix(in oklab, var(${roleVar("heading")}) 18%, var(${roleVar("background")}))` : `color-mix(in oklab, #fff 85%, var(${roleVar("background")}))`};`,
  ];
}

function roleDeclarations(theme: Theme, scheme: Scheme, mode: Mode): string[] {
  const map = roleMapFor(scheme, mode);
  if (!map) return [];
  return [...roles.map((role) => {
    const r = resolveRoleRef(map, role, mode);
    const value = r.ref
      ? refExpression(r.ref)
      : colorExpression(`var(${roleVar(r.fallback!.role)})`, r.fallback!.mix);
    return `${roleVar(role)}: ${value};`;
  }), ...toneDeclarations(theme, scheme, mode)];
}

const block = (selector: string, decls: string[], indent = "") =>
  decls.length ? `${indent}${selector} {\n${decls.map((d) => `${indent}  ${d}`).join("\n")}\n${indent}}` : "";

/** Standalone SVG for a brand glyph, drawn in black (it is used as a mask). */
export function glyphSvg(g: Glyph): string {
  const paint = g.style === "fill" ? `fill="#000"` : `fill="none" stroke="#000" stroke-width="${g.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${g.viewBox}" ${paint}>${g.paths.map((d) => `<path d="${d}"/>`).join("")}</svg>`;
}

/** CSS `url()` of a glyph as a data URI. */
export function glyphUrl(g: Glyph): string {
  return `url("data:image/svg+xml,${encodeURIComponent(glyphSvg(g)).replace(/'/g, "%27")}")`;
}

export type CompileOptions = {
  /** Resolves a font file `src` (usually an asset id) to a public URL. */
  resolveAssetUrl?: (src: string) => string;
};

/**
 * Google Fonts stylesheet for the theme's `google` fonts, requesting only the
 * weights its type roles use (plus 400/700 for body copy and <strong>), or
 * every declared weight when the theme turns on a section kit. Fonts no role
 * uses are the theme's library of alternates and are not downloaded.
 * Returns null when the theme uses no Google fonts.
 */
export function googleFontsUrl(theme: Theme): string | null {
  const used = new Set(Object.values(theme.typeset.roles).map((r) => r.font));
  const google = theme.typeset.fonts.filter((f) => f.source === "google" && used.has(f.id));
  if (!google.length) return null;
  const families = google.map((font) => {
    const available = font.weights;
    const snap = (w: number) =>
      available ? available.reduce((best, a) => (Math.abs(a - w) < Math.abs(best - w) ? a : best)) : w;
    const weights = new Set<number>();
    for (const role of Object.values(theme.typeset.roles)) if (role.font === font.id) weights.add(snap(role.weight));
    if (theme.typeset.roles.body.font === font.id) [400, 700].forEach((w) => weights.add(snap(w)));
    // Kit CSS sets its own weights, so a kit theme loads every weight the font declares.
    if (theme.kits?.length && available) available.forEach((w) => weights.add(w));
    if (!weights.size) weights.add(snap(400));
    const list = [...weights].sort((a, b) => a - b).join(";");
    return `family=${encodeURIComponent(font.family).replace(/%20/g, "+")}:wght@${list}`;
  });
  return `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
}

function fontFaces(theme: Theme, opts: CompileOptions): string[] {
  const resolve = opts.resolveAssetUrl ?? ((s: string) => s);
  return theme.typeset.fonts.flatMap((font) =>
    font.files.map((file) =>
      block("@font-face", [
        `font-family: ${JSON.stringify(font.family)};`,
        `src: url(${JSON.stringify(resolve(file.src))}) format(${JSON.stringify(file.format)});`,
        `font-weight: ${file.weight};`,
        `font-style: ${file.style};`,
        "font-display: swap;",
      ]),
    ),
  );
}

function buttonDeclarations(theme: Theme, style: ButtonStyle): string[] {
  const radius = radiusValue(theme, style.radius);
  const shadow = style.shadow ? `var(--${CSS_PREFIX}-shadow-${style.shadow})` : "none";
  const hover = {
    none: { transform: "none", filter: "none", shadow },
    darken: { transform: "none", filter: "brightness(0.92)", shadow },
    lift: { transform: "translateY(-2px)", filter: "none", shadow },
    // "Press" pairs with hard-offset shadows: the button sinks into its shadow.
    press: { transform: "translate(2px, 2px)", filter: "none", shadow: "none" },
    glow: { transform: "none", filter: "none", shadow: `0 0 0 4px oklch(from var(${roleVar("focusRing")}) l c h / 0.35)` },
  }[style.hover];
  const p = `--${CSS_PREFIX}-btn`;
  return [
    `${p}-radius: ${radius};`,
    `${p}-border-width: ${style.borderWidth}px;`,
    `${p}-shadow: ${shadow};`,
    `${p}-font: var(--${CSS_PREFIX}-font-${style.fontRole});`,
    `${p}-weight: ${style.weight};`,
    `${p}-case: ${style.uppercase ? "uppercase" : "none"};`,
    `${p}-tracking: ${style.tracking}em;`,
    `${p}-px: var(--${CSS_PREFIX}-space-${style.paddingX});`,
    `${p}-py: var(--${CSS_PREFIX}-space-${style.paddingY});`,
    `${p}-hover-transform: ${hover.transform};`,
    `${p}-hover-filter: ${hover.filter};`,
    `${p}-hover-shadow: ${hover.shadow};`,
  ];
}

const radiusFactors = { none: 0, sm: 0.5, md: 1, lg: 1.5, xl: 2.5 } as const;
const radiusPx = (base: number, step: RadiusStep) => (step === "full" ? 9999 : round(base * radiusFactors[step], 2));

function radiusValue(theme: Theme, step: ButtonStyle["radius"]): string {
  return `var(--${CSS_PREFIX}-radius-${step})`;
}

function rootDeclarations(theme: Theme): string[] {
  const d: string[] = [];
  const { typeset, space, shape, motion } = theme;

  for (const token of theme.palette) {
    const parsed = parseColor(token.value);
    d.push(`${tokenVar(token.id)}: ${parsed ? formatOklch(parsed) : token.value};`);
  }

  for (const role of fontRoles) {
    const setting = typeset.roles[role];
    const font = typeset.fonts.find((f) => f.id === setting.font) ?? typeset.fonts[0]!;
    const p = `--${CSS_PREFIX}-font-${role}`;
    d.push(
      `${p}: ${JSON.stringify(font.family)}, ${font.fallback};`,
      `${p}-weight: ${setting.weight};`,
      `${p}-tracking: ${setting.tracking}em;`,
      `${p}-leading: ${setting.lineHeight};`,
      `${p}-case: ${setting.uppercase ? "uppercase" : "none"};`,
    );
  }

  const s = typeset.scale;
  for (const step of typeSteps) {
    d.push(
      `${typeStepVar(step)}: ${fluid(s.baseMin * s.ratioMin ** step, s.baseMax * s.ratioMax ** step, s.viewportMin, s.viewportMax)};`,
    );
  }

  for (let n = 0; n <= 32; n++) {
    d.push(`--${CSS_PREFIX}-space-${n}: ${fluid(space.unitMin * n, space.unitMax * n, s.viewportMin, s.viewportMax)};`);
  }
  for (const [name, n] of Object.entries(spaceSteps)) {
    d.push(`--${CSS_PREFIX}-gap-${name}: var(--${CSS_PREFIX}-space-${n});`);
  }

  const r = shape.radius;
  d.push(
    ...radiusSteps.map((step) => `--${CSS_PREFIX}-radius-${step}: ${radiusPx(r, step)}px;`),
    `--${CSS_PREFIX}-border-width: ${shape.borderWidth}px;`,
  );
  for (const sh of shape.shadows) {
    d.push(
      `--${CSS_PREFIX}-shadow-${sh.id}: ${sh.inset ? "inset " : ""}${sh.x}px ${sh.y}px ${sh.blur}px ${sh.spread}px ${refExpression(normalizeRef(sh.color))};`,
    );
  }

  const off = motion.profile === "none";
  d.push(
    `--${CSS_PREFIX}-duration-fast: ${off ? 0 : motion.durationFast}ms;`,
    `--${CSS_PREFIX}-duration-base: ${off ? 0 : motion.durationBase}ms;`,
    `--${CSS_PREFIX}-duration-slow: ${off ? 0 : motion.durationSlow}ms;`,
    `--${CSS_PREFIX}-ease: ${motion.easing};`,
    `--${CSS_PREFIX}-entrance-distance: ${motion.profile === "lively" ? "32px" : "12px"};`,
    `--${CSS_PREFIX}-nav-in: ${off ? 0 : motion.nav.durationIn}ms;`,
    `--${CSS_PREFIX}-nav-out: ${off ? 0 : motion.nav.durationOut}ms;`,
  );

  const defaultButton = theme.buttons.find((b) => b.id === theme.defaultButton) ?? theme.buttons[0]!;
  d.push(...buttonDeclarations(theme, defaultButton));

  d.push(`color-scheme: ${theme.modeStrategy === "dual" ? "light dark" : theme.modeStrategy};`);
  return d;
}

/** CSS length of a frame value. */
export const frameLength = (v: SpaceStepOrPx | RadiusStepOrPx, scale: "gap" | "radius"): string =>
  "px" in v ? `${v.px}px` : `var(--${CSS_PREFIX}-${scale}-${v.step})`;

/** The same value in px at a viewport width, for previews drawn at another size. */
export function frameLengthPx(theme: Pick<Theme, "space" | "shape" | "typeset">, v: SpaceStepOrPx | RadiusStepOrPx, scale: "gap" | "radius", width: number): number {
  if ("px" in v) return v.px;
  if (scale === "radius") return radiusPx(theme.shape.radius, v.step as RadiusStep);
  const { viewportMin, viewportMax } = theme.typeset.scale;
  const along = Math.min(1, Math.max(0, (width - viewportMin) / (viewportMax - viewportMin)));
  return round(spaceSteps[v.step as SpaceStep] * (theme.space.unitMin + (theme.space.unitMax - theme.space.unitMin) * along), 2);
}

const isSquare = (v: RadiusStepOrPx) => ("px" in v ? v.px === 0 : v.step === "none");

/**
 * The page frame. `--qb-frame-*` variables appear only when the theme moves
 * away from the default frame: the base CSS carries the same defaults as
 * fallbacks, so one section set to `card` works in a theme of bands.
 * `[data-frame]` marks the real page root, which keeps the rules for the
 * viewport off the theme previews inside the admin.
 */
function frameRules(theme: Theme): string[] {
  const { frame } = theme;
  const root = `[data-theme="${theme.id}"]`;
  const page = `${root}[data-frame]`;
  const out: string[] = [];

  if (JSON.stringify(frame) !== JSON.stringify(FrameSchema.parse({}))) {
    const steps: [string, Frame["gutter"] | Frame["radius"], "gap" | "radius"][] = [
      ["gutter", frame.gutter, "gap"],
      ["gap", frame.gap, "gap"],
      ["card-radius", frame.radius, "radius"],
    ];
    const at = (bp: Breakpoint) =>
      steps.flatMap(([name, value, scale]) => (value[bp] ? [`--${CSS_PREFIX}-frame-${name}: ${frameLength(value[bp], scale)};`] : [])).join(" ");
    out.push(
      perBreakpoint((bp) => (at(bp) ? `${root} { ${at(bp)} }` : "")),
      block(root, [`--${CSS_PREFIX}-frame-card-shadow: ${frame.shadow ? `var(--${CSS_PREFIX}-shadow-${frame.shadow})` : "none"};`]),
    );
  }

  // `clip`, not `hidden`: a scroll container here would break sticky headers.
  const corners = frame.viewportRadius;
  if (breakpointNames.some((bp) => corners[bp] && !isSquare(corners[bp]))) {
    out.push(
      perBreakpoint((bp) => {
        const v = corners[bp];
        if (!v) return "";
        return isSquare(v) ? `${page} { border-radius: 0; overflow: visible; }` : `${page} { border-radius: ${frameLength(v, "radius")}; overflow: clip; }`;
      }),
    );
  }

  // Plain values: the palette variables do not exist outside the theme root.
  const color = (id: string) => tokenHex(theme, id);
  const viewport = color(frame.viewportColor);
  if (viewport) out.push(block(`body:has(${page})`, [`background-color: ${viewport};`]));
  const mark = frame.selection && ([color(frame.selection.background), color(frame.selection.text)] as const);
  if (mark?.[0] && mark[1]) out.push(block(`${page} ::selection`, [`background-color: ${mark[0]};`, `color: ${mark[1]};`]));
  const bar = frame.scrollbar && ([color(frame.scrollbar.thumb), color(frame.scrollbar.track)] as const);
  if (bar?.[0] && bar[1]) out.push(block(`:root:has(${page})`, [`scrollbar-color: ${bar[0]} ${bar[1]};`]));
  return out;
}

export type CompiledTheme = { css: string; hash: string };

/**
 * Compiles a theme to CSS scoped under `[data-theme="<id>"]`, so several
 * themes can coexist on one page (side-by-side previews, the admin itself).
 *
 * Markup contract:
 *   <html data-theme="lume" data-mode="light|dark|system" data-scheme="cream">
 *     <section data-scheme="navy-spotlight">…</section>
 */
export function compileTheme(theme: Theme, opts: CompileOptions = {}): CompiledTheme {
  const t = `[data-theme="${theme.id}"]`;
  const parts: string[] = [];

  parts.push(...fontFaces(theme, opts));
  parts.push(block(t, rootDeclarations(theme)));

  const schemeSel = (scheme: string, mode?: string) => {
    const m = mode ? `[data-mode="${mode}"]` : "";
    return [`${t}${m} [data-scheme="${scheme}"]`, `${t}${m}[data-scheme="${scheme}"]`].join(",\n");
  };
  const paintText = `color: var(${roleVar("text")});`;

  const [firstMode] = activeModes(theme);
  for (const scheme of theme.schemes) {
    parts.push(block(schemeSel(scheme.id), [...roleDeclarations(theme, scheme, firstMode!), paintText]));
  }
  // Apart from the roles, so a bare section can carry a scheme and still show the canvas behind it.
  const painted = `:is(${theme.schemes.map((s) => `[data-scheme="${s.id}"]`).join(", ")}):where(:not([data-shape="bare"]))`;
  parts.push(block(`${t} ${painted},\n${t}${painted}`, [`background-color: var(${roleVar("background")});`]));

  if (theme.modeStrategy === "dual") {
    const dark = theme.schemes
      .filter((s) => s.dark)
      .map((s) => ({ id: s.id, decls: roleDeclarations(theme, s, "dark") }));
    for (const s of dark) parts.push(block(schemeSel(s.id, "dark"), s.decls));
    parts.push(block(`${t}[data-mode="light"]`, ["color-scheme: light;"]), block(`${t}[data-mode="dark"]`, ["color-scheme: dark;"]));
    const system = dark.map((s) => block(schemeSel(s.id, "system"), s.decls, "  ")).join("\n");
    if (system) parts.push(`@media (prefers-color-scheme: dark) {\n${system}\n}`);
  }

  for (const style of theme.buttons) {
    parts.push(block(`${t} [data-button-style="${style.id}"]`, buttonDeclarations(theme, style)));
  }

  parts.push(...frameRules(theme));

  if (theme.brand.glyphs.length) parts.push(block(t, theme.brand.glyphs.map((g) => `--${CSS_PREFIX}-glyph-${g.id}: ${glyphUrl(g)};`)));
  for (const g of theme.surfaces.gradients) {
    parts.push(block(`${t} [data-gradient="${g.id}"]`, [`background-image: ${gradientExpression(g)};`]));
  }
  parts.push(...surfaceRules(theme));
  for (const d of theme.decor) parts.push(block(`${t} [data-decor="${d.id}"]`, decorDeclarations(d)));
  for (const e of theme.effects.presets) parts.push(block(`${t} [data-effect="${e.id}"]`, effectDeclarations(e)));

  // Cross-document view transitions cannot be scoped; one theme owns a storefront page.
  if (theme.motion.transition === "native" && theme.motion.profile !== "none") {
    parts.push(
      `@view-transition { navigation: auto; }`,
      `::view-transition-group(root) { animation-duration: ${theme.motion.durationBase}ms; animation-timing-function: ${theme.motion.easing}; }`,
    );
  }

  const css = parts.filter(Boolean).join("\n\n") + "\n";
  return { css, hash: hashString(css) };
}

/** FNV-1a — stable cache key for compiled CSS; not cryptographic. */
export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
