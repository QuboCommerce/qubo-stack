import { describe, expect, it } from "bun:test";
import { consentSettings, consentTextDefaults, consentTextPaths, ga4Id, publicConsent, sparseConsentTexts, textAt } from "./consent";

const on = { enabled: true, categories: { functional: true, analytics: true, marketing: false } };

describe("consentSettings", () => {
  it("is off until set up, and survives settings saved in an older or broken shape", () => {
    expect(consentSettings(null).enabled).toBe(false);
    const s = consentSettings({ enabled: true, style: "spaceship", categories: { analytics: false }, texts: { fr: { title: 3 } } });
    expect(s).toMatchObject({ enabled: true, style: "card", categories: { functional: true, analytics: false, marketing: true }, policyLink: null });
    expect(s.texts).toEqual({});
  });
});

describe("publicConsent", () => {
  it("is nothing while the banner is off", () => {
    expect(publicConsent(null, "fr-BE")).toBeNull();
    expect(publicConsent({ ...on, enabled: false }, "fr-BE")).toBeNull();
  });

  it("asks again when the categories a site uses change", () => {
    const a = publicConsent(on, "fr-BE")!;
    expect(a.categories).toEqual(["functional", "analytics"]);
    expect(publicConsent({ ...on, style: "bar" }, "fr-BE")!.version).toBe(a.version);
    expect(publicConsent({ ...on, categories: { ...on.categories, marketing: true } }, "fr-BE")!.version).not.toBe(a.version);
  });

  it("fills each language from its defaults, one text at a time", () => {
    const texts = { "nl-BE": { title: "Hallo", categoryLabels: { functional: "Kaarten" } } };
    const nl = publicConsent({ ...on, texts }, "nl-BE")!.texts;
    expect(nl.title).toBe("Hallo");
    expect(nl.categoryLabels).toEqual({ ...consentTextDefaults("nl").categoryLabels, functional: "Kaarten" });
    expect(publicConsent({ ...on, texts }, "fr-BE")!.texts).toEqual(consentTextDefaults("fr"));
    expect(publicConsent({ ...on, texts }, "de-DE")!.texts).toEqual(consentTextDefaults("en"));
  });
});

describe("texts", () => {
  it("has every text in every built-in language", () => {
    for (const l of ["nl", "fr", "en"]) for (const p of consentTextPaths) expect(textAt(consentTextDefaults(l), p)).not.toBe("");
  });

  it("stores only what differs from the defaults", () => {
    const d = consentTextDefaults("fr-BE");
    expect(sparseConsentTexts("fr-BE", (p) => (p === "title" ? "Bonjour" : p === "categoryHelp.analytics" ? "Chiffres" : p === "body" ? " " : textAt(d, p)))).toEqual({
      title: "Bonjour",
      categoryHelp: { analytics: "Chiffres" },
    });
  });
});

describe("ga4Id", () => {
  const ids = [
    { hostname: "example.be", id: "G-AAAA1111" },
    { hostname: "shop.example.be", id: "G-BBBB2222" },
  ];
  it("picks the id of the host, with or without www, else the first", () => {
    expect(ga4Id(ids, "shop.example.be")).toBe("G-BBBB2222");
    expect(ga4Id(ids, "www.shop.example.be:443")).toBe("G-BBBB2222");
    expect(ga4Id(ids, "other.example")).toBe("G-AAAA1111");
    expect(ga4Id([], "example.be")).toBeNull();
  });
  it("needs an exact host when asked, so test hosts stay out of the live figures", () => {
    expect(ga4Id(ids, "example.dev.test", true)).toBeNull();
    expect(ga4Id(ids, "example.be", true)).toBe("G-AAAA1111");
  });
});
