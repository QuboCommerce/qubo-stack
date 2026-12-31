import { describe, expect, it } from "bun:test";
import { renderToString } from "react-dom/server";
import type { ConsentInfo } from "../core";
import { registry } from "../library";
import { consentCookie, isStaff, readConsent } from "../runtime";

const labels = { necessary: "N", functional: "F", analytics: "A", marketing: "M" };
const consent: ConsentInfo = {
  version: "functional.marketing",
  categories: ["functional", "marketing"],
  style: "card",
  position: "bottom-start",
  policyLink: null,
  texts: { title: "T", body: "B", acceptAll: "Yes", rejectAll: "No", customise: "Choose", save: "Save", categoryLabels: labels, categoryHelp: labels, placeholderTitle: "Held back", placeholderBody: "Why", placeholderButton: "Allow and load" },
};

const render = (name: string, props: Record<string, unknown>, metadata: Record<string, unknown> = {}, isEditing = false) => {
  const def = registry.get(name)!;
  return renderToString(def.component({ ...def.defaults, id: "n1", ...props, puck: { metadata, isEditing } }) as never);
};
const category = (html: string) => /data-qb-consent="(\w+)"/.exec(html)?.[1];
const loads = (html: string) => / src="https/.test(html);

describe("gated embeds", () => {
  it("loads straight away without a banner and in the editor", () => {
    const url = "https://www.youtube.com/watch?v=abc";
    for (const html of [render("Embed", { url }), render("Embed", { url }, { consent }, true)]) {
      expect(html).toStartWith("<iframe");
      expect(html).toContain('src="https://www.youtube-nocookie.com/embed/abc"');
      expect(html).not.toContain("consent");
    }
    expect(render("Map", {})).toContain('<iframe class="qb-map-frame" data-size="md" src="https://maps.google.com');
  });

  it("holds the address back until the visitor agrees to the provider's category", () => {
    const at = (url: string) => {
      const html = render("Embed", { url }, { consent });
      expect(loads(html)).toBe(false);
      expect(html).toContain("Held back");
      expect(html).toContain(`href="${url}"`);
      return category(html);
    };
    expect(at("https://www.youtube.com/watch?v=abc")).toBe("marketing");
    expect(at("https://vimeo.com/12345")).toBe("marketing");
    expect(at("https://www.google.com/maps/embed?pb=1")).toBe("functional");
    expect(at("https://calendly.com/someone")).toBe("functional");
    expect(at("https://lume.salonized.com/widget")).toBe("functional");
  });

  it("gates the map section, by the provider of its custom address", () => {
    const map = render("Map", {}, { consent });
    expect(category(map)).toBe("functional");
    expect(loads(map)).toBe(false);
    expect(category(render("Map", { embedUrl: "https://vimeo.com/1" }, { consent }))).toBe("marketing");
  });

  it("keeps the node handle on the placeholder", () => {
    const html = render("Embed", { url: "https://vimeo.com/1", css: "opacity: 0.5" }, { consent });
    expect(html).toStartWith('<div data-qb-node="n1" class="qb-consent-gate"');
    expect(html.match(/data-qb-node/g)).toHaveLength(1);
  });
});

describe("consent cookie", () => {
  const stored = (version: string, c: Partial<Record<"functional" | "analytics" | "marketing", boolean>>) =>
    `a=1; ${consentCookie(version, { functional: false, analytics: false, marketing: false, ...c }, { now: 1, secure: true }).split(";")[0]}`;

  it("remembers a choice, and asks again for another version or a broken value", () => {
    expect(readConsent(stored("v1", { functional: true }), "v1")).toEqual({ necessary: true, decided: true, functional: true, analytics: false, marketing: false });
    expect(readConsent(stored("v1", {}), "v1").decided).toBe(true);
    for (const cookies of ["", "qb_consent=%", "qb_consent=nope", "qb_consent=null", stored("v0", { functional: true })])
      expect(readConsent(cookies, "v1")).toEqual({ necessary: true, decided: false, functional: false, analytics: false, marketing: false });
  });

  it("lasts 180 days on this site only", () => {
    const cookie = consentCookie("v1", { functional: true, analytics: false, marketing: false }, { now: 1, secure: true });
    expect(cookie).toContain("Max-Age=15552000; SameSite=Lax; Secure");
    expect(cookie).not.toContain("Domain");
  });
});

it("recognises staff of this site only", () => {
  expect(isStaff("x=1; qubo_staff=aa.bb", "bb")).toBe(true);
  expect(isStaff("qubo_staff=aa.bb", "cc")).toBe(false);
  expect(isStaff("qubo_staff=", "")).toBe(false);
});
