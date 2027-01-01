import { describe, expect, it } from "vitest";
import {
  baseCss,
  builtInThemes,
  collapseMode,
  compileTheme,
  contrastRatio,
  defineTheme,
  IntroSchema,
  introStaged,
  lumeTheme,
  woosterTheme,
  diagnoseTheme,
  expandToDual,
  extraFontUrls,
  fontPreloads,
  frameLengthPx,
  googleFontsUrl,
  parseColor,
  renameToken,
  resolveRoleColor,
  smossieTheme,
  themeFontUses,
  toHex,
  tokenHex,
  typeStepPx,
  usedBy,
  type ThemeInput,
} from "../src";

const minimal: ThemeInput = {
  id: "mini",
  name: "Mini",
  modeStrategy: "light",
  palette: [
    { id: "paper", name: "Paper", value: "#ffffff" },
    { id: "ink", name: "Ink", value: "#111111" },
    { id: "brand", name: "Brand", value: "#1d4ed8" },
  ],
  schemes: [{ id: "base", name: "Base", light: { background: "paper", text: "ink", primary: "brand", onPrimary: "paper" } }],
  defaultScheme: "base",
  typeset: {
    fonts: [{ id: "sys", family: "system-ui" }],
    roles: { display: { font: "sys" }, heading: { font: "sys" }, body: { font: "sys" }, accent: { font: "sys" }, mono: { font: "sys" } },
  },
  buttons: [{ id: "default", name: "Default" }],
  defaultButton: "default",
};

describe("schema", () => {
  it("fills defaults for a minimal theme", () => {
    const t = defineTheme(minimal);
    expect(t.space.unitMin).toBe(4);
    expect(t.motion.entrance).toBe("fade");
    expect(t.flavor.id).toBe("fancy");
  });

  it("rejects non-slug ids", () => {
    expect(() => defineTheme({ ...minimal, id: "Not A Slug" })).toThrow();
  });

  it("parses every built-in theme", () => {
    expect(Object.keys(builtInThemes).sort()).toEqual(["hm-froid", "lume", "smossie", "tailg", "wooster"]);
  });
});

describe("color", () => {
  it("computes WCAG contrast", () => {
    expect(contrastRatio(parseColor("#000")!, parseColor("#fff")!)).toBe(21);
  });
  it("round-trips hex", () => {
    expect(toHex(parseColor("#EE5934")!)).toBe("#ee5934");
  });
});

describe("resolve", () => {
  const t = defineTheme(minimal);
  const scheme = t.schemes[0]!;

  it("falls back for unset optional roles", () => {
    const link = resolveRoleColor(t, scheme, "light", "link");
    expect(toHex(link!)).toBe("#1d4ed8");
    const muted = resolveRoleColor(t, scheme, "light", "textMuted");
    expect(muted?.alpha).toBeCloseTo(0.72);
  });

  it("renames a token everywhere", () => {
    const next = renameToken(smossieTheme, "paper", "linen");
    expect(usedBy(next, "paper")).toHaveLength(0);
    expect(usedBy(next, "linen").length).toBe(usedBy(smossieTheme, "paper").length);
    expect(usedBy(next, "linen").length).toBeGreaterThan(20);
    expect(() => renameToken(smossieTheme, "paper", "ink")).toThrow();
  });

  it("collapses and expands modes", () => {
    const wooster = builtInThemes.wooster;
    const dark = collapseMode(wooster, "dark");
    expect(dark.modeStrategy).toBe("dark");
    expect(dark.schemes.every((s) => !s.light && s.dark)).toBe(true);
    const dual = expandToDual(dark);
    expect(dual.schemes.every((s) => s.light && s.dark)).toBe(true);
  });
});

describe("compile", () => {
  it("builds a Google Fonts URL with only the weights the roles use", () => {
    expect(googleFontsUrl(defineTheme(minimal))).toBeNull();
    const url = googleFontsUrl(
      defineTheme({
        ...minimal,
        typeset: {
          fonts: [
            { id: "inter", family: "Inter", source: "google" },
            { id: "dm", family: "DM Serif Display", source: "google" },
          ],
          roles: {
            display: { font: "dm", weight: 400 },
            heading: { font: "inter", weight: 700 },
            body: { font: "inter", weight: 400 },
            accent: { font: "inter", weight: 600 },
            mono: { font: "inter", weight: 500 },
          },
        },
      }),
    );
    expect(url).toBe(
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=DM+Serif+Display:wght@400&display=swap",
    );
  });

  it("snaps requested weights to the weights a font provides", () => {
    const url = googleFontsUrl(
      defineTheme({
        ...minimal,
        typeset: {
          fonts: [{ id: "dm", family: "DM Serif Display", source: "google", weights: [400] }],
          roles: {
            display: { font: "dm", weight: 400 },
            heading: { font: "dm", weight: 700 },
            body: { font: "dm", weight: 400 },
            accent: { font: "dm", weight: 600 },
            mono: { font: "dm", weight: 500 },
          },
        },
      }),
    );
    expect(url).toBe("https://fonts.googleapis.com/css2?family=DM+Serif+Display:wght@400&display=swap");
  });

  it("skips library fonts that no role uses", () => {
    const url = googleFontsUrl(
      defineTheme({
        ...minimal,
        kits: [{ id: "chapters" }],
        typeset: {
          fonts: [
            { id: "dela", family: "Dela Gothic One", source: "google", weights: [400] },
            { id: "tilt", family: "Tilt Warp", source: "google", weights: [400] },
          ],
          roles: {
            display: { font: "dela", weight: 400 },
            heading: { font: "dela", weight: 400 },
            body: { font: "dela", weight: 400 },
            accent: { font: "dela", weight: 400 },
            mono: { font: "dela", weight: 400 },
          },
        },
      }),
    );
    expect(url).toBe("https://fonts.googleapis.com/css2?family=Dela+Gothic+One:wght@400&display=swap");
  });

  it("loads every declared weight when the theme turns on a kit", () => {
    const url = googleFontsUrl(
      defineTheme({
        ...minimal,
        kits: [{ id: "chapters" }],
        typeset: {
          fonts: [{ id: "m", family: "Manrope", source: "google", weights: [400, 500, 600, 700, 800] }],
          roles: {
            display: { font: "m", weight: 700 },
            heading: { font: "m", weight: 700 },
            body: { font: "m", weight: 400 },
            accent: { font: "m", weight: 700 },
            mono: { font: "m", weight: 400 },
          },
        },
      }),
    );
    expect(url).toBe("https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap");
  });

  it("emits scoped tokens, schemes and buttons", () => {
    const { css, hash } = compileTheme(defineTheme(minimal));
    expect(css).toContain('[data-theme="mini"] {');
    expect(css).toContain("--qb-color-brand: oklch(");
    expect(css).toContain('[data-theme="mini"] [data-scheme="base"]');
    expect(css).toContain("--qb-primary: var(--qb-color-brand);");
    expect(css).toContain("--qb-link: var(--qb-primary);");
    expect(css).toContain("--qb-text-muted: oklch(from var(--qb-text) l c h / 0.72);");
    expect(css).toContain('[data-button-style="default"]');
    expect(css).toContain("color-scheme: light;");
    expect(css).not.toContain('data-mode="dark"');
    expect(hash).toMatch(/^[0-9a-z]+$/);
  });

  it("emits dark + system blocks only for dual themes", () => {
    const { css } = compileTheme(builtInThemes.wooster);
    expect(css).toContain('[data-theme="wooster"][data-mode="dark"] [data-scheme="paper"]');
    expect(css).toContain("@media (prefers-color-scheme: dark)");
    const collapsed = compileTheme(collapseMode(builtInThemes.wooster, "light")).css;
    expect(collapsed).not.toContain("prefers-color-scheme");
  });

  it("emits tone variables so dark schemes can swap logos and plate packshots", () => {
    const { css } = compileTheme(builtInThemes.wooster);
    expect(builtInThemes.wooster.defaultMode).toBe("system");
    expect(css).toMatch(/\[data-mode="dark"\] \[data-scheme="paper"\][^}]*--qb-tone: dark;[^}]*--qb-on-dark: block;[^}]*--qb-blend-plate: color-mix/);
    expect(css).toMatch(/\[data-theme="wooster"\] \[data-scheme="paper"\][^}]*--qb-tone: light;[^}]*--qb-blend-plate: transparent[^}]*--qb-glow: color-mix\(in oklab, #fff 85%/);
    expect(css).toMatch(/\[data-mode="dark"\] \[data-scheme="paper"\][^}]*--qb-glow: color-mix\(in oklab, var\(--qb-heading\) 18%/);
    expect(defineTheme(minimal).defaultMode).toBe("system");
  });

  it("is deterministic", () => {
    expect(compileTheme(smossieTheme).hash).toBe(compileTheme(smossieTheme).hash);
  });

  it("resolves font asset urls", () => {
    const t = defineTheme({
      ...minimal,
      typeset: { ...minimal.typeset, fonts: [{ id: "sys", family: "Brand", source: "asset", files: [{ src: "asset_123" }] }] },
    });
    const { css } = compileTheme(t, { resolveAssetUrl: (id) => `https://cdn.test/${id}.woff2` });
    expect(css).toContain('url("https://cdn.test/asset_123.woff2")');
  });
});

describe("doctor", () => {
  it("scores a clean minimal theme highly and rates it essential", () => {
    const r = diagnoseTheme(defineTheme(minimal));
    expect(r.findings.filter((f) => f.severity === "error")).toEqual([]);
    expect(r.health).toBeGreaterThanOrEqual(80);
    expect(r.richness.tier).toBe("essential");
  });

  it("flags raw colours, missing tokens and bad contrast", () => {
    const bad = defineTheme({
      ...minimal,
      palette: [...minimal.palette, { id: "pale", name: "Pale", value: "#eeeeee" }],
      schemes: [{ id: "base", name: "Base", light: { background: "paper", text: "pale", primary: "nope", onPrimary: "paper" } }],
    });
    const checks = diagnoseTheme(bad).findings.map((f) => f.check);
    expect(checks).toContain("scheme.unknown-token");
    expect(checks).toContain("contrast");
    expect(diagnoseTheme(bad).health).toBeLessThan(80);
  });

  it("checks accent text only when a scheme maps it", () => {
    const pale = [...minimal.palette, { id: "pale", name: "Pale", value: "#eeeeee" }];
    const pairs = (accentText?: string) =>
      diagnoseTheme(
        defineTheme({
          ...minimal,
          palette: pale,
          schemes: [{ id: "base", name: "Base", light: { background: "paper", text: "ink", primary: "brand", onPrimary: "paper", ...(accentText ? { accentText } : {}) } }],
        }),
      ).contrast.filter((c) => c.fg === "accentText");
    expect(pairs()).toEqual([]);
    expect(pairs("pale")).toMatchObject([{ pass: false }]);
    expect(toHex(resolveRoleColor(defineTheme(minimal), defineTheme(minimal).schemes[0]!, "light", "accentText")!)).toBe("#1d4ed8");
  });

  it("gives built-in themes a passing grade", () => {
    for (const theme of Object.values(builtInThemes)) {
      const r = diagnoseTheme(theme);
      const errors = r.findings.filter((f) => f.severity === "error");
      expect(errors, `${theme.id}: ${errors.map((e) => e.message).join("\n")}`).toEqual([]);
    }
  });

  it("rates smossie richer than the minimal theme", () => {
    expect(diagnoseTheme(smossieTheme).richness.score).toBeGreaterThan(diagnoseTheme(defineTheme(minimal)).richness.score);
  });
});

describe("design language sections", () => {
  it("fills brand, surfaces, decor, effects and transitions for themes saved before them", () => {
    const t = defineTheme(minimal);
    expect(t.brand.logo).toBeNull();
    expect(t.surfaces.gradients.map((g) => g.id)).toContain("glow");
    expect(t.decor.map((d) => d.id)).toEqual(expect.arrayContaining(["accent", "squiggle", "brush", "circle"]));
    expect(t.effects.presets.map((e) => e.kind)).toEqual(expect.arrayContaining(["snow", "aurora", "grain"]));
    expect(t.motion.transition).toBe("");
    expect(t.motion.transitions.map((x) => x.id)).toEqual(["translucent", "icon", "fullscreen"]);
    expect(t.motion.nav).toMatchObject({ enter: "slide", exit: "fade" });
  });

  it("keeps the intro off and the glyph list empty for themes saved before them", () => {
    const t = defineTheme(minimal);
    expect(t.motion.intro).toMatchObject({ enabled: false, exit: "fade", frequency: "session", hold: 900 });
    expect(t.brand.glyphs).toEqual([]);
    expect(compileTheme(t).css).not.toContain("--qb-glyph-");
  });

  it("runs a stored plain intro as before and turns staged only for what needs stages", () => {
    const plain = woosterTheme.motion.intro;
    expect(introStaged(plain)).toBe(false);
    expect(plain).toMatchObject({ exit: "doors", hold: 1100, duration: 720, endOn: ["timer"], links: [], pages: "all", contentEnter: "none" });
    const intro = (v: object) => introStaged(IntroSchema.parse(v));
    expect(intro({ pages: "home", grow: 1.2 })).toBe(false);
    expect(intro({ media: { video: null } })).toBe(false);
    expect(intro({ media: { poster: { url: "/p.jpg" } } })).toBe(true);
    expect(intro({ links: [{ label: "Prijzen", link: { kind: "page", value: "prijzen" } }] })).toBe(true);
    expect(intro({ endOn: ["timer", "interaction"] })).toBe(true);
    expect(intro({ stages: { brandExit: "fly-up" } })).toBe(true);
    expect(intro({ stages: { brandFrom: 1.5, brandTo: 2 } })).toBe(true);
    expect(intro({ contentEnter: "rise" })).toBe(true);
    expect(() => intro({ links: [{ label: "x", link: { kind: "action", value: "nope" } }] })).toThrow();
  });

  it("compiles brand glyphs to scoped mask urls and rejects markup in path data", () => {
    const glyph = { id: "tray", name: "Tray", paths: ["M3 7h18v8H3Z"] };
    const { css } = compileTheme(defineTheme({ ...minimal, brand: { glyphs: [glyph] } }));
    expect(css).toMatch(/\[data-theme="mini"\] \{[^}]*--qb-glyph-tray: url\("data:image\/svg\+xml,/);
    expect(css).toContain(encodeURIComponent('d="M3 7h18v8H3Z"').slice(0, 10));
    expect(() => defineTheme({ ...minimal, brand: { glyphs: [{ ...glyph, paths: ['M0 0"/><script>'] }] } })).toThrow();
  });

  it("paints gradients and decor on the element so they follow the section scheme", () => {
    const { css } = compileTheme(defineTheme(minimal));
    expect(css).toContain('[data-theme="mini"] [data-gradient="glow"] {');
    expect(css).toMatch(/radial-gradient\(circle at 50% 0%, oklch\(from var\(--qb-primary\) l c h \/ 0\.22\) 0%/);
    expect(css).toMatch(/\[data-decor="squiggle"\] \{\s+--qb-decor-color: var\(--qb-accent-text\);\s+--qb-decor-thickness: 3px;/);
    expect(css).toContain("--qb-nav-in: 380ms;");
    expect(css).not.toContain("@view-transition");
  });

  it("compiles stripes as a repeating gradient in px and inset shadows", () => {
    const t = defineTheme({ ...minimal, shape: { radius: 3, shadows: [{ id: "plate", name: "Plate", y: 1, blur: 0, inset: true, color: { token: "cream", mix: { alpha: 0.5 } } }] } });
    const { css } = compileTheme(t);
    expect(css).toContain('[data-gradient="brushed-lines"] {');
    expect(css).toMatch(/repeating-linear-gradient\(0deg, oklch\(from var\(--qb-text\) l c h \/ 0\.05\) 0px, oklch\(from var\(--qb-text\) l c h \/ 0\.05\) 1\.02px/);
    expect(css).toMatch(/--qb-shadow-plate: inset 0px 1px 0px 0px/);
  });

  it("opts into native cross-document transitions only when chosen", () => {
    const t = defineTheme({ ...minimal, motion: { transition: "native" } });
    expect(compileTheme(t).css).toContain("@view-transition { navigation: auto; }");
    const off = defineTheme({ ...minimal, motion: { transition: "native", profile: "none" } });
    expect(compileTheme(off).css).not.toContain("@view-transition");
  });
});

describe("surfaces", () => {
  const layerCss = (layer: Record<string, unknown>, surfaces: Record<string, unknown> = {}) => {
    const theme = defineTheme({ ...minimal, surfaces: { presets: [{ id: "s", name: "S", layers: [layer] }], ...surfaces } } as ThemeInput);
    return compileTheme(theme).css.split("\n\n").filter((r) => r.includes('[data-surface="s"][data-layer="0"]')).join("\n");
  };

  it("paints a gradient of the theme, and nothing when it is gone", () => {
    const css = layerCss({ kind: "gradient", gradient: "glow", opacity: 0.4, blend: "screen" });
    expect(css).toContain("background-image: radial-gradient(circle at 50% 0%, oklch(from var(--qb-primary) l c h / 0.22) 0%");
    expect(css).toContain("opacity: 0.4;");
    expect(css).toContain("mix-blend-mode: screen;");
    expect(layerCss({ kind: "gradient", gradient: "gone" })).toBe("");
  });

  it("places a radial in the section's own colours", () => {
    const stops = [{ paint: { role: "accent", alpha: 0.5 }, at: 0 }, { paint: { role: "accent", alpha: 0 }, at: 70 }];
    const circle = layerCss({ kind: "radial", at: { x: 50, y: 35 }, size: { x: 10, y: 10 }, stops });
    expect(circle).toContain("radial-gradient(circle farthest-corner at 50% 35% in srgb, oklch(from var(--qb-accent) l c h / 0.5) 0%, oklch(from var(--qb-accent) l c h / 0) 70%)");
    expect(circle).not.toContain("opacity:");
    expect(circle).not.toContain("fixed");
    expect(layerCss({ kind: "radial", shape: "ellipse", size: { x: 60, y: 40 }, attach: "viewport", stops })).toMatch(/ellipse 60% 40% at 50% 50%[^}]*background-attachment: fixed;/);
  });

  it("draws noise as an inline svg at the tile size", () => {
    const css = layerCss({ kind: "noise", frequency: 0.5, octaves: 3, tile: 300, opacity: 0.22, blend: "overlay" });
    const svg = decodeURIComponent(css.match(/url\("data:image\/svg\+xml,([^"]+)"\)/)![1]!);
    expect(svg).toContain('baseFrequency="0.5" numOctaves="3" stitchTiles="stitch"');
    expect(css).toContain("background-size: 300px;");
  });

  it("scatters the same specks every time, as many as asked", () => {
    const layer = { kind: "sparkle", density: 7, size: 2, tile: 200 };
    expect(layerCss(layer).match(/radial-gradient\(circle/g)).toHaveLength(7);
    expect(layerCss(layer)).toBe(layerCss(layer));
    expect(layerCss(layer)).toContain("background-size: 200px 200px;");
  });

  it("swaps art from lg, and clips the side that is visible after a flip", () => {
    const media = { url: "/m/a.svg" };
    const css = layerCss({ kind: "art", media, mediaWide: { url: "/m/wide.svg" }, fit: "stretch", position: "bottom-right", flip: "both", clipTo: "top" });
    expect(css).toContain('background: url("/m/a.svg") bottom right / 100% 100% no-repeat;');
    expect(css).toMatch(/@media \(min-width: 1024px\) \{ [^{]+\{ background-image: url\("\/m\/wide\.svg"\); \} \}/);
    expect(css).toContain("transform: scale(-1);");
    expect(css).toContain("clip-path: inset(50% 0 0);");
    expect(layerCss({ kind: "art", media, clipTo: "top" })).toContain("clip-path: inset(0 0 50%);");
    expect(layerCss({ kind: "art" })).toBe("");
  });

  it("keeps art at a lowest height per breakpoint and grows a bottom one upwards", () => {
    const art = (position: "top" | "bottom") => defineTheme({ ...minimal, surfaces: { presets: [{ id: "waves", name: "Waves", layers: [{ kind: "art", media: { url: "/w.svg" }, position, minHeight: { base: 0, lg: 500 } }] }] } });
    const top = compileTheme(art("top")).css;
    expect(top).toMatch(/@media \(min-width: 1024px\) \{ [^{]*data-surface="waves"[^{]*\{ min-height: 500px; \}/);
    expect(top).not.toContain("top: auto;");
    expect(compileTheme(art("bottom")).css).toContain("top: auto;");
  });

  it("turns the bottom waves of the Lumé theme round and leaves the top ones", () => {
    const layer = (id: string) => lumeTheme.surfaces.presets.find((s) => s.id === id)!.layers[0];
    expect(layer("waves-full-bottom")).toMatchObject({ flip: "both" });
    expect(layer("waves-full-top")).toMatchObject({ flip: "none" });
  });

  it("keeps a media url inside its string and its style tag", () => {
    const css = layerCss({ kind: "art", media: { url: '/a".svg</style><script>' } });
    expect(css).toContain('url("/a%22.svg%3C/style%3E%3Cscript%3E")');
  });

  it("ships the built-in presets and round trips them through JSON", () => {
    const theme = defineTheme(minimal);
    expect(theme.surfaces.presets.map((s) => s.id)).toEqual(["grain-fine", "grain-sand", "grain-card", "spotlight", "spotlight-center"]);
    expect(defineTheme(JSON.parse(JSON.stringify(theme)))).toEqual(theme);
  });

  it("reports missing references in the doctor", () => {
    const layers = [{ kind: "gradient" as const, gradient: "gone" }, { kind: "art" as const }];
    const theme = defineTheme({ ...minimal, surfaces: { presets: [{ id: "s", name: "S", layers }] }, frame: { canvasSurface: "nope" } });
    const checks = diagnoseTheme(theme).findings.map((f) => f.check);
    expect(checks).toEqual(expect.arrayContaining(["frame.surface", "surface.gradient", "surface.art"]));
    expect(diagnoseTheme(defineTheme(minimal)).findings.some((f) => f.check.startsWith("surface."))).toBe(false);
  });
});

describe("page frame", () => {
  const night = { id: "night", name: "Night", light: { background: "ink", text: "paper", primary: "brand", onPrimary: "paper" } };
  const framed = (frame: ThemeInput["frame"], extra: Partial<ThemeInput> = {}) => defineTheme({ ...minimal, schemes: [...minimal.schemes, night], frame, ...extra });

  it("adds nothing to a theme that keeps the default frame", () => {
    const css = compileTheme(defineTheme(minimal)).css;
    expect(css).not.toContain("--qb-frame-");
    expect(css).not.toContain("[data-frame]");
    expect(css).not.toContain("::selection");
  });

  it("sets role variables for every scheme and paints every scheme except on bare sections", () => {
    const css = compileTheme(framed({})).css;
    const rules = css.split("\n\n");
    const roles = rules.find((r) => r.includes('[data-scheme="night"]') && r.includes("--qb-background:"))!;
    expect(roles).toContain("color: var(--qb-text);");
    expect(roles).not.toContain("background-color:");
    const paint = rules.filter((r) => r.includes("background-color:"));
    expect(paint).toHaveLength(1);
    expect(paint[0]).toContain('[data-scheme="base"]');
    expect(paint[0]).toContain('[data-scheme="night"]');
    expect(paint[0]).toContain(':where(:not([data-shape="bare"]))');
  });

  it("compiles steps and exact px per breakpoint", () => {
    const css = compileTheme(
      framed(
        { mode: "cards", gutter: { base: { px: 10 }, md: { step: "lg" } }, radius: { base: { px: 28 }, "2xl": { step: "full" } }, shadow: "soft" },
        { shape: { shadows: [{ id: "soft", name: "Soft", color: "ink" }] } },
      ),
    ).css;
    expect(css).toMatch(/\[data-theme="mini"\] \{[^}]*--qb-frame-gutter: 10px;[^}]*--qb-frame-card-radius: 28px;/);
    expect(css).toMatch(/@media \(min-width: 768px\) \{ \[data-theme="mini"\] \{ --qb-frame-gutter: var\(--qb-gap-lg\);/);
    expect(css).toMatch(/@media \(min-width: 1536px\) \{ \[data-theme="mini"\] \{ --qb-frame-card-radius: var\(--qb-radius-full\);/);
    expect(css).toContain("--qb-frame-card-shadow: var(--qb-shadow-soft);");
  });

  it("measures a frame value at a viewport width", () => {
    // Space unit 4px to 6px between 360 and 1440; `lg` is 8 units.
    const theme = framed({}, { space: { unitMin: 4, unitMax: 6 }, shape: { radius: 8 }, typeset: { ...minimal.typeset, scale: { viewportMin: 360, viewportMax: 1440 } } });
    expect(frameLengthPx(theme, { step: "lg" }, "gap", 320)).toBe(32);
    expect(frameLengthPx(theme, { step: "lg" }, "gap", 900)).toBe(40);
    expect(frameLengthPx(theme, { step: "lg" }, "gap", 1920)).toBe(48);
    expect(frameLengthPx(theme, { step: "xl" }, "radius", 900)).toBe(20);
    expect(frameLengthPx(theme, { px: 11 }, "radius", 900)).toBe(11);
  });

  it("keeps the top margin of the first section on the canvas", () => {
    expect(baseCss).toMatch(/:where\(\[data-frame\]\) \{ display: flow-root;/);
  });

  it("rounds the page only where the viewport radius is set", () => {
    const css = compileTheme(framed({ viewportRadius: { base: { px: 32 }, sm: { px: 0 } } })).css;
    expect(css).toContain('[data-theme="mini"][data-frame] { border-radius: 32px; overflow: clip; }');
    expect(css).toContain('@media (min-width: 640px) { [data-theme="mini"][data-frame] { border-radius: 0; overflow: visible; } }');
  });

  it("writes the browser colours as plain values, outside the theme scope", () => {
    const theme = framed({ viewportColor: "brand", selection: { background: "ink", text: "paper" }, scrollbar: { thumb: "ink", track: "paper" } });
    const css = compileTheme(theme).css;
    expect(css).toContain('body:has([data-theme="mini"][data-frame]) {\n  background-color: #1d4ed8;');
    expect(css).toContain("scrollbar-color: #111111 #ffffff;");
    expect(css).toMatch(/::selection \{\n  background-color: #111111;\n  color: #ffffff;/);
    expect(tokenHex(theme, "brand")).toBe("#1d4ed8");
    expect(tokenHex(theme, "gone")).toBeUndefined();
  });

  it("follows a renamed token and counts it as used", () => {
    const theme = framed({ viewportColor: "brand", selection: { background: "brand", text: "paper" } });
    expect(usedBy(theme, "brand").filter((u) => u.schemeId.startsWith("frame:"))).toHaveLength(2);
    const { frame } = renameToken(theme, "brand", "navy");
    expect(frame.viewportColor).toBe("navy");
    expect(frame.selection).toEqual({ background: "navy", text: "paper" });
  });

  it("reports references that no longer exist", () => {
    const checks = (frame: ThemeInput["frame"]) => diagnoseTheme(framed(frame)).findings.map((f) => f.check);
    expect(checks({ canvasScheme: "gone" })).toContain("frame.scheme");
    expect(checks({ shadow: "gone" })).toContain("frame.shadow");
    expect(checks({ viewportColor: "gone" })).toContain("frame.unknown-token");
    expect(checks({ canvasScheme: "night", viewportColor: "ink" }).filter((c) => c.startsWith("frame."))).toEqual([]);
  });

  it("refuses a value that is both a step and px", () => {
    expect(() => framed({ gap: { base: { step: "sm", px: 4 } as never } })).toThrow();
  });
});

describe("type precision", () => {
  const typeset = minimal.typeset;
  const google = { id: "inter", family: "Inter", source: "google" as const, weights: [300, 400, 700] };

  it("compiles text shadows on the element, so the colour follows the scheme", () => {
    const css = compileTheme(defineTheme({ ...minimal, shape: { textShadows: [{ id: "soft", name: "Soft", x: 2, y: 1, blur: 1, color: { role: "text", alpha: 0.15 } }] } })).css;
    expect(css).toContain(`[data-text-shadow="soft"] {\n  text-shadow: 2px 1px 1px oklch(from var(--qb-text) l c h / 0.15);`);
  });

  it("writes exact sizes per breakpoint in steps mode and keeps the fluid size of steps without one", () => {
    const fluid = compileTheme(defineTheme(minimal)).css;
    const theme = defineTheme({ ...minimal, typeset: { ...typeset, scale: { mode: "steps", steps: { "5": { base: 36, md: 48, xl: 72 } } } } });
    const css = compileTheme(theme).css;
    expect(css).toContain("--qb-step-5: 2.25rem;");
    expect(css).toContain(`@media (min-width: 768px) { [data-theme="mini"] { --qb-step-5: 3rem; } }`);
    expect(css).toContain(`@media (min-width: 1280px) { [data-theme="mini"] { --qb-step-5: 4.5rem; } }`);
    const step4 = /--qb-step-4: .*/.exec(fluid)![0];
    expect(css).toContain(step4);
    expect([700, 768, 1100, 1280].map((w) => typeStepPx(theme.typeset.scale, 5, w))).toEqual([36, 48, 48, 72]);
  });

  it("gives a step its own line height only where the theme sets one", () => {
    const css = compileTheme(defineTheme({ ...minimal, typeset: { ...minimal.typeset, scale: { mode: "steps", steps: { "5": { base: 36, lineHeight: 1.11 }, "4": { base: 30 } } } } })).css;
    expect(css).toContain("--qb-step-5-leading: 1.11;");
    expect(css).not.toContain("--qb-step-4-leading");
  });

  it("ignores stored steps while the scale is fluid", () => {
    const stored = { ...minimal, typeset: { ...typeset, scale: { steps: { "5": { base: 36, md: 48 } } } } };
    expect(compileTheme(defineTheme(stored)).css).toBe(compileTheme(defineTheme(minimal)).css);
  });

  it("asks for cuts the theme does not load in requests of their own", () => {
    const theme = defineTheme({ ...minimal, typeset: { fonts: [google], roles: { ...Object.fromEntries(Object.keys(typeset.roles).map((r) => [r, { font: "inter" }])), heading: { font: "inter", weight: 700, style: "italic" } } as never } });
    expect(googleFontsUrl(theme)).toBe("https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap");
    expect(extraFontUrls(theme, [...themeFontUses(theme), { role: "body", weight: 200, italic: false }, { role: "body", weight: 700, italic: false }])).toEqual([
      "https://fonts.googleapis.com/css2?family=Inter:wght@300&display=swap",
      "https://fonts.googleapis.com/css2?family=Inter:ital,wght@1,700&display=swap",
    ]);
  });

  it("preloads the uploaded files the display, heading and body roles are set in", () => {
    const files = [
      { src: "/a-300.ttf", weight: 300, format: "truetype" as const },
      { src: "/a-300i.ttf", weight: 300, style: "italic" as const, format: "truetype" as const },
      { src: "/a-700.otf", weight: 700, format: "opentype" as const },
    ];
    const roles = { ...typeset.roles, heading: { font: "own", weight: 300, style: "italic" as const }, display: { font: "own", weight: 600 } };
    const theme = defineTheme({ ...minimal, typeset: { fonts: [...typeset.fonts, { id: "own", family: "Own", source: "asset", files }], roles } });
    expect(fontPreloads(theme)).toEqual([
      { href: "/a-700.otf", type: "font/otf" },
      { href: "/a-300i.ttf", type: "font/ttf" },
    ]);
    expect(compileTheme(theme).css).toContain("--qb-font-heading-style: italic;");
  });
});

describe("button styles", () => {
  const css = (buttons: ThemeInput["buttons"], extra: Partial<ThemeInput> = {}) => compileTheme(defineTheme({ ...minimal, buttons, ...extra })).css;
  const rule = (out: string, selector: string) => out.split("\n\n").filter((r) => r.startsWith(`[data-theme="mini"] ${selector} {`)).join("\n");
  const shine = { effect: "shine", shine: { color: { role: "accent" }, size: 0.08, duration: 4000 } } as const;

  it("adds nothing to a theme whose buttons use none of the new options", () => {
    const out = css([{ id: "default", name: "Default" }, { id: "pill", name: "Pill", radius: "full", hover: "press" }]);
    expect(out).not.toContain(".qb-button");
    expect(out).not.toMatch(/--qb-btn-(gradient|line|shine|text-shadow|active)/);
  });

  it("paints on the button, so role colours follow the section and not the page", () => {
    const out = css([{ id: "default", name: "Default", fill: "gradient", gradient: { from: { role: "primary" }, to: { role: "accent", alpha: 0.5 }, angle: 90 } }]);
    expect(rule(out, ".qb-button")).toContain("--qb-btn-gradient: linear-gradient(90deg, var(--qb-primary), oklch(from var(--qb-accent) l c h / 0.5));");
    expect(out.slice(0, out.indexOf("\n}"))).not.toContain("--qb-btn-gradient");
  });

  it("clears what the default style sets on a style that does not have it", () => {
    const out = css([{ id: "default", name: "Default", ...shine, borderColor: { role: "border" } }, { id: "plain", name: "Plain" }]);
    expect(rule(out, ".qb-button")).toContain("--qb-btn-line: var(--qb-border);");
    const plain = rule(out, '[data-button-style="plain"]');
    expect(plain).toContain("--qb-btn-line: initial;");
    expect(plain).toContain("--qb-btn-shine: initial;");
  });

  it("runs the shine for its duration and stops it when the theme has no motion", () => {
    const own = rule(css([{ id: "default", name: "Default", ...shine }]), ".qb-button");
    expect(own).toContain("--qb-btn-shine-size: 0.08em;");
    expect(own).toContain("--qb-btn-shine-duration: 4000ms;");
    expect(rule(css([{ id: "default", name: "Default", ...shine }], { motion: { profile: "none" } }), ".qb-button")).toContain("--qb-btn-shine-duration: 0ms;");
  });

  it("uses its own hover shadow, text shadow and press", () => {
    const shape = {
      shadows: [{ id: "low", name: "Low", color: "ink" }, { id: "high", name: "High", color: "ink" }],
      textShadows: [{ id: "soft", name: "Soft", x: 2, y: 1, blur: 1, color: { role: "text", alpha: 0.2 } }],
    } as const;
    const own = (o: object) => css([{ id: "default", name: "Default" }, { id: "x", name: "X", shadow: "low", hover: "lift", ...o }], { shape: shape as unknown as ThemeInput["shape"] });
    const x = rule(own({ hoverShadow: "high", textShadow: "soft", press: true }), '[data-button-style="x"]');
    expect(x).toContain("--qb-btn-hover-shadow: var(--qb-shadow-high);");
    expect(x).toContain("--qb-btn-text-shadow: 2px 1px 1px oklch(from var(--qb-text) l c h / 0.2);");
    expect(x).toContain("--qb-btn-active-transform: translateY(-2px) scale(0.95);");
    expect(rule(own({}), '[data-button-style="x"]')).toContain("--qb-btn-hover-shadow: var(--qb-shadow-low);");
  });

  it("lets a shadow take a section colour", () => {
    const shape = { shadows: [{ id: "glow", name: "Glow", x: 6, y: 8, blur: 24, paint: { role: "accent", alpha: 0.9 } }] };
    const out = css([{ id: "default", name: "Default", shadow: "glow" }], { shape });
    const value = "--qb-shadow-glow: 6px 8px 24px 0px oklch(from var(--qb-accent) l c h / 0.9);";
    expect(rule(out, "[data-scheme]")).toContain(value);
    expect(rule(out, ".qb-button")).toContain("--qb-btn-shadow: var(--qb-shadow-glow);");
    expect(diagnoseTheme(defineTheme({ ...minimal, shape })).findings.map((f) => f.check)).not.toContain("shadow.unknown-token");
  });

  it("accepts padding between two steps", () => {
    expect(css([{ id: "default", name: "Default", paddingX: 8, paddingY: 4.8 }])).toContain("--qb-btn-py: calc(var(--qb-space-1) * 4.8);");
  });

  it("sets a height and the strength of soft buttons per style, and resets both on the next", () => {
    const css = compileTheme(defineTheme({ ...minimal, buttons: [{ id: "tall", name: "Tall", size: "2xl", softAlpha: 0.5 }, { id: "plain", name: "Plain" }] })).css;
    const rule = (id: string) => css.slice(css.indexOf(`[data-button-style="${id}"]`)).split("}")[0];
    expect(rule("tall")).toContain("--qb-btn-min-h: 56px;");
    expect(rule("tall")).toContain("--qb-btn-soft: 0.5;");
    expect(rule("plain")).toContain("--qb-btn-min-h: auto;");
    expect(rule("plain")).toContain("--qb-btn-soft: 0.18;");
  });

  it("reports a shadow the theme does not have", () => {
    const theme = defineTheme({ ...minimal, buttons: [{ id: "default", name: "Default", hoverShadow: "gone", textShadow: "gone" }] });
    expect(diagnoseTheme(theme).findings.filter((f) => f.check === "buttons.shadow")).toHaveLength(2);
  });
});
