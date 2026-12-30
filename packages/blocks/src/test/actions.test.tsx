import { describe, expect, it } from "bun:test";
import { renderToString } from "react-dom/server";
import { registry, socialHref } from "../library";
import { mapsApp, registerAction } from "../runtime";

const render = (name: string, props: Record<string, unknown>, puck: Record<string, unknown> = {}) => {
  const def = registry.get(name)!;
  return renderToString(def.component({ ...def.defaults, id: "t", ...props, puck: { metadata: {}, ...puck } }) as never);
};

describe("action bus", () => {
  const fakeDoc = () => ({ documentElement: { dataset: {} as Record<string, string> } }) as unknown as Document;

  it("lists answered actions on the page until they are unregistered", () => {
    const doc = fakeDoc();
    const listed = () => doc.documentElement.dataset.qbActions;
    const off = registerAction(doc, "open-chat", () => {});
    const offSecond = registerAction(doc, "open-chat", () => {});
    registerAction(doc, "share", () => {});
    expect(listed()).toBe("open-chat share");
    off();
    expect(listed()).toBe("open-chat share");
    offSecond();
    expect(listed()).toBe("share");
  });
});

describe("mapsApp", () => {
  const on = (userAgent: string, maxTouchPoints = 0) => mapsApp("Rue A 1, Liège", { userAgent, maxTouchPoints });
  it("opens the app of phones and tablets, and leaves computers to the web map", () => {
    expect(on("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")!.app).toBe("maps://?q=Rue%20A%201%2C%20Li%C3%A8ge");
    expect(on("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)!.app).toStartWith("maps:");
    expect(on("Mozilla/5.0 (Linux; Android 15; Pixel 9)")!.app).toBe("geo:0,0?q=Rue%20A%201%2C%20Li%C3%A8ge");
    expect(on("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBeNull();
    expect(on("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBeNull();
  });
});

describe("SocialLinks", () => {
  it("turns handles, numbers and addresses into links", () => {
    expect(socialHref("instagram", "@lume.laser")).toBe("https://www.instagram.com/lume.laser");
    expect(socialHref("tiktok", "@lume")).toBe("https://www.tiktok.com/@lume");
    expect(socialHref("facebook", "facebook.com/lume")).toBe("https://facebook.com/lume");
    expect(socialHref("youtube", "https://youtube.com/c/x")).toBe("https://youtube.com/c/x");
    expect(socialHref("whatsapp", "+32 470 12 34 56")).toBe("https://wa.me/32470123456");
    expect(socialHref("phone", "03 / 123.45.67")).toBe("tel:031234567");
    expect(socialHref("email", "hi@lume.be")).toBe("mailto:hi@lume.be");
    expect(socialHref("instagram", " ")).toBeUndefined();
  });

  it("names icon links for screen readers and skips the ones without an address", () => {
    const out = render("SocialLinks", { items: [{ platform: "instagram", url: "lume", label: "" }, { platform: "x", url: "", label: "" }] });
    expect(out).toContain('aria-label="Instagram"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out.match(/<li>/g)).toHaveLength(1);
    expect(render("SocialLinks", { items: [{ platform: "x", url: "", label: "" }] })).toBe("");
    expect(render("SocialLinks", { items: [{ platform: "x", url: "", label: "" }] }, { isEditing: true })).toContain('aria-label="X"');
  });
});

describe("ScrollTop", () => {
  it("works as a link without scripts, named in the site's language", () => {
    const out = render("ScrollTop", {}, { metadata: { locale: "fr-BE" } });
    expect(out).toMatch(/href="#"/);
    expect(out).toContain('aria-label="Retour en haut"');
    expect(out).toContain('data-qb-action="scroll-top"');
  });
});
