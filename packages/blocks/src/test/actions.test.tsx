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

describe("SocialLinks and ScrollTop looks", () => {
  const items = [{ platform: "tiktok", url: "lume", label: "" }];
  it("writes nothing extra while the settings are left alone", () => {
    expect(render("SocialLinks", { items, look: "icon-label" })).not.toMatch(/data-gap|data-text-shadow|style=/);
    expect(render("ScrollTop", {})).not.toMatch(/data-size|style=/);
  });
  it("takes a gap, a shadow under the names and another icon per link", () => {
    const out = render("SocialLinks", { items: [{ ...items[0], icon: "tiktok-solid" }], look: "icon-label", gap: "md", labelShadow: "softer" });
    expect(out).toContain("--qb-social-gap:var(--qb-gap-md)");
    expect(out).toContain('<span data-text-shadow="softer">TikTok</span>');
    expect(out).toContain('fill="currentColor"');
  });
  it("sizes the back to top button and moves it from the corner", () => {
    const out = render("ScrollTop", { size: "lg", offset: 32 });
    expect(out).toContain('data-size="lg"');
    expect(out).toContain("--qb-top-offset:32px");
  });
});

describe("ChatLauncher", () => {
  it("shows the status line and the suggested questions that have text", () => {
    const out = render("ChatLauncher", { status: "Online", suggestions: [{ text: "Does it hurt?" }, { text: " " }] }, { isEditing: true });
    expect(out).toContain("<small>Online</small>");
    expect(out.match(/<div class="qb-chat-suggestions|<li class="qb-chat-suggestions/g)).toHaveLength(1);
    expect(out.match(/<button type="button">/g)).toHaveLength(1);
    const plain = render("ChatLauncher", {}, { isEditing: true });
    expect(plain).not.toMatch(/qb-chat-suggestions|<small>/);
  });
});
