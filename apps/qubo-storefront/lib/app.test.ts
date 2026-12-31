import { describe, expect, it } from "bun:test";
import { builtInThemes } from "@qubo/stylekit";
import { publicApp } from "@qubo/shared/app";
import { appColor, appManifest } from "./app";
import type { Storefront } from "./site";

const page = "0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44";
const library = "/api/media/0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44/1c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e45.svg";
const site = (settings: object, rest: object = {}) =>
  ({
    origin: "https://example.test",
    locale: "fr-BE",
    basePath: "/fr",
    theme: builtInThemes[0],
    app: publicApp({ enabled: true, ...settings }, { locale: "fr-BE", siteName: "Example", paths: new Map([[page, "/reserver"]]) }) ?? undefined,
    ...rest,
  }) as unknown as Storefront;

describe("app manifest", () => {
  it("opens the app in the language of the page that links it", () => {
    const m = appManifest(site({ startPage: page, shortcuts: [{ name: "Réserver", shortName: "", page }], icon: { url: library } }))!;
    expect(m).toMatchObject({ id: "/", scope: "/", start_url: "/fr/reserver", lang: "fr-BE", shortcuts: [{ name: "Réserver", url: "/fr/reserver" }] });
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.icons.map((i) => ("purpose" in i ? `${i.sizes} ${i.purpose}` : i.sizes))).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
    expect(appManifest(site({}))!.start_url).toBe("/fr");
  });

  it("takes the page's background when the theme sets no browser bar colour", () => {
    const theme = structuredClone(builtInThemes[0]!);
    const scheme = theme.schemes.find((s) => s.id === theme.defaultScheme)!;
    theme.palette.push({ ...theme.palette[0]!, id: "app-test", value: "#336699" });
    scheme.light = { ...(scheme.light ?? scheme.dark)!, background: "app-test" };
    theme.modeStrategy = "light";
    theme.frame.viewportColor = "";
    expect(appColor({ theme })).toBe("#336699");
  });

  it("names an image from elsewhere without drawing icons from it", () => {
    expect(appManifest(site({ icon: { url: "https://cdn.example/logo.png" } }))!.icons).toEqual([{ src: "https://cdn.example/logo.png", sizes: "any" }]);
  });

  it("does not exist while the app is off", () => {
    expect(appManifest(site({ enabled: false }))).toBeNull();
  });
});
