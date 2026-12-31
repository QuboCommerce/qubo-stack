import { activeModes, resolveRoleColor, toHex, tokenHex } from "@qubo/stylekit";
import { APP_ICONS, appIconSource, type AppIconName } from "@qubo/storage";
import { hashText } from "@qubo/blocks";
import type { Storefront } from "./site";

/** The site as an installable app: its icons and its web app manifest. */

const at = (sf: Storefront, path: string) => (path === "/" ? sf.basePath || "/" : `${sf.basePath}${path}`);

/** Behind the icon, around the page while it opens and in the bar above it: the theme's browser bar colour, else the page's own background. */
export function appColor({ theme }: Pick<Storefront, "theme">): string {
  if (!theme) return "#ffffff";
  const scheme = theme.schemes.find((s) => s.id === theme.defaultScheme) ?? theme.schemes[0];
  const background = scheme && resolveRoleColor(theme, scheme, activeModes(theme)[0]!, "background");
  return tokenHex(theme, theme.frame.viewportColor) ?? (background ? toHex(background) : "#ffffff");
}

/** The app's own icon, else the brand mark, else the favicon. */
export function appIconImage(sf: Storefront): string | undefined {
  const brand = sf.theme?.brand;
  return sf.app?.icon?.url || brand?.mark?.url || brand?.favicon?.url || undefined;
}

/** Changes with the picture and the colour, so an icon can be cached for good. */
export const appIconVersion = (sf: Storefront) => hashText(`${appIconImage(sf) ?? ""}|${appColor(sf)}`);

/** Where the storefront serves a PNG of the icon; undefined when it cannot draw one. */
export const appIconUrl = (sf: Storefront, name: AppIconName) => (sf.app && appIconSource(appIconImage(sf)) ? `/app-icon/${name}.png?v=${appIconVersion(sf)}` : undefined);

export const manifestUrl = (sf: Storefront) => `${sf.basePath}/manifest.webmanifest`;

const RTL = ["ar", "fa", "he", "ur"];

export function appManifest(sf: Storefront) {
  const { app } = sf;
  if (!app) return null;
  const image = appIconImage(sf);
  const names = (Object.keys(APP_ICONS) as AppIconName[]).filter((n) => APP_ICONS[n].purpose === "any" || (APP_ICONS[n].purpose === "maskable" && app.maskable));
  const icons = names.flatMap((n) => {
    const src = appIconUrl(sf, n);
    return src ? [{ src, sizes: `${APP_ICONS[n].size}x${APP_ICONS[n].size}`, type: "image/png", purpose: APP_ICONS[n].purpose }] : [];
  });
  return {
    // The same app in every language and wherever it opens.
    id: "/",
    scope: "/",
    start_url: at(sf, app.startPath),
    name: app.name,
    short_name: app.shortName,
    ...(app.description ? { description: app.description } : {}),
    lang: sf.locale,
    dir: RTL.includes(sf.locale.slice(0, 2)) ? "rtl" : "ltr",
    display: app.display,
    orientation: app.orientation,
    theme_color: appColor(sf),
    background_color: appColor(sf),
    // An image from elsewhere is only named, never fetched here.
    icons: icons.length ? icons : image ? [{ src: image, sizes: "any" }] : [],
    ...(app.categories.length ? { categories: app.categories } : {}),
    ...(app.shortcuts.length ? { shortcuts: app.shortcuts.map((s) => ({ name: s.name, ...(s.shortName ? { short_name: s.shortName } : {}), url: at(sf, s.path) })) } : {}),
    // Lets the page ask whether it is already installed.
    prefer_related_applications: false,
    related_applications: [{ platform: "webapp", url: `${sf.origin}${manifestUrl(sf)}` }],
  };
}
