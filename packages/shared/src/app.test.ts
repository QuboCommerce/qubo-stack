import { describe, expect, it } from "bun:test";
import { appSettings, publicApp, sparseAppTexts } from "./app";

const START = "6b0f4f0e-3c39-4d6c-9d0e-0d4c1a2b3c4d";
const GONE = "6b0f4f0e-3c39-4d6c-9d0e-0d4c1a2b3c4e";
const at = { locale: "fr-BE", siteName: "Maison", paths: new Map([[START, "/appli"]]) };

describe("app settings", () => {
  it("stays off until it is turned on", () => {
    expect(publicApp(null, at)).toBeNull();
    expect(publicApp({ name: "X" }, at)).toBeNull();
  });

  it("follows the site's name and falls back to the home page", () => {
    const app = publicApp({ enabled: true, startPage: GONE }, at)!;
    expect(app).toMatchObject({ name: "Maison", shortName: "Maison", startPath: "/", display: "standalone", icon: null });
    expect(app.texts.install).toBe("Installer");
  });

  it("resolves pages and drops shortcuts to pages that are not published", () => {
    const app = publicApp({ enabled: true, startPage: START, shortcuts: [{ name: "Agenda", page: START }, { name: "Old", page: GONE }] }, at)!;
    expect(app.startPath).toBe("/appli");
    expect(app.shortcuts).toEqual([{ name: "Agenda", shortName: "", path: "/appli" }]);
  });

  it("keeps the good fields of a damaged row and refuses script addresses", () => {
    const s = appSettings({ enabled: true, name: "App", display: "vr", icon: { url: "javascript:alert(1)" }, shortcuts: "no" });
    expect(s).toMatchObject({ enabled: true, name: "App", display: "standalone", icon: null, shortcuts: [] });
  });

  it("saves only the texts that differ from the built-in ones", () => {
    const own = sparseAppTexts("nl-BE", (k) => (k === "install" ? "Installeren" : k === "body" ? "Boek sneller." : ""));
    expect(own).toEqual({ body: "Boek sneller." });
    expect(publicApp({ enabled: true, texts: { "nl-BE": own } }, { ...at, locale: "nl-BE" })!.texts).toMatchObject({ body: "Boek sneller.", install: "Installeren" });
  });
});
