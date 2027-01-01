import { lumeTheme, type ThemeInput } from "@qubo/stylekit";
import { pageLink, type Shell } from "./content";
import type { MediaKit } from "./media";

type Surfaces = NonNullable<ThemeInput["surfaces"]>;
type Fonts = NonNullable<NonNullable<ThemeInput["typeset"]>["fonts"]>;

/** Phone and wide artwork per surface; other surfaces have none. */
function artwork(kit: MediaKit, surface: string) {
  const name = surface === "sheet" ? "subtle-both" : surface.match(/^waves-(.+?)(?:-light)?$/)?.[1];
  return name ? { media: kit.get(`art/wave-${name}-mobile.svg`), mediaWide: kit.get(`art/wave-${name}-desktop.svg`) } : null;
}

/** The committed theme with the customer's fonts, logos, wave art and intro videos in it. */
export function filledTheme(kit: MediaKit, shell: Shell): ThemeInput {
  const presets: Surfaces["presets"] = lumeTheme.surfaces.presets.map((preset) => {
    const art = artwork(kit, preset.id);
    return art ? { ...preset, layers: preset.layers.map((l) => (l.kind === "art" ? { ...l, ...art } : l)) } : preset;
  });
  const fonts: Fonts = lumeTheme.typeset.fonts.map((font) => {
    // The files name their own family, which can carry a suffix.
    const uploaded = kit.fonts.find((f) => f.family.startsWith(font.family));
    if (!uploaded) throw new Error(`Font "${font.family}" was not uploaded; the library has ${kit.fonts.map((f) => f.family).join(", ")}`);
    return { ...font, family: uploaded.family, source: "asset", files: uploaded.files };
  });
  return {
    ...lumeTheme,
    typeset: { ...lumeTheme.typeset, fonts },
    surfaces: { ...lumeTheme.surfaces, presets },
    brand: {
      ...lumeTheme.brand,
      logo: { ...kit.get("/branding/lume-darkbrown.svg"), alt: shell.siteName },
      logoInverse: { ...kit.get("/branding/lume-cream.svg"), alt: shell.siteName },
      mark: { ...kit.get("/icons/android-icon-192x192.png"), alt: shell.siteName },
      favicon: { ...kit.get("/icons/favicon-96x96.png"), alt: shell.siteName },
      ogImage: { ...kit.get("/sso/lume-thumbnail.png"), alt: shell.siteName },
    },
    motion: {
      ...lumeTheme.motion,
      intro: {
        ...lumeTheme.motion.intro,
        media: {
          ...lumeTheme.motion.intro.media,
          video: kit.get("/videos/promo-hero.mp4"),
          videoAlt: kit.get("promo-hero.webm"),
          videoMobile: kit.get("/videos/promo-hero-mobile.mp4"),
          videoMobileAlt: kit.get("promo-hero-mobile.webm"),
          poster: kit.get("promo-hero-poster.jpg"),
        },
        links: shell.intro.map((l) => ({ label: l.label, link: pageLink(l.page) })),
      },
    },
  };
}
