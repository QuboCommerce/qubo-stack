import { describe, expect, it } from "bun:test";
import { collectTranslatableStrings, linkTarget, resolveLink } from "../core";
import { registry } from "../library";

describe("resolveLink", () => {
  const primary = {};
  const nl = { basePath: "/nl" };

  it("keeps primary-locale links root relative", () => {
    expect(resolveLink({ kind: "collection", value: "all" }, primary)).toBe("/collections/all");
    expect(resolveLink({ kind: "page", value: "home" }, primary)).toBe("/");
    expect(resolveLink({ kind: "url", value: "/#rayons" }, primary)).toBe("/#rayons");
  });

  it("puts secondary-locale links under the prefix", () => {
    expect(resolveLink({ kind: "collection", value: "all" }, nl)).toBe("/nl/collections/all");
    expect(resolveLink({ kind: "page", value: "home" }, nl)).toBe("/nl");
    expect(resolveLink({ kind: "url", value: "/#rayons" }, nl)).toBe("/nl#rayons");
    expect(resolveLink({ kind: "url", value: "https://example.com/x" }, nl)).toBe("https://example.com/x");
  });

  it("leaves in-page anchors alone", () => {
    expect(resolveLink({ kind: "anchor", value: "contact" }, nl)).toBe("#contact");
    expect(resolveLink({ kind: "anchor", value: "#" }, nl)).toBe("#");
  });
});

describe("whatsapp, maps and action links", () => {
  it("builds a WhatsApp chat from any way of writing the number", () => {
    expect(resolveLink({ kind: "whatsapp", value: "+32 470 12 34 56" }, {})).toBe("https://wa.me/32470123456");
    expect(resolveLink({ kind: "whatsapp", value: "0032 470/12.34.56", arg: "Bonjour, une question & plus" }, {})).toBe(
      "https://wa.me/32470123456?text=Bonjour%2C%20une%20question%20%26%20plus",
    );
  });

  it("points maps at the web map and hands the address to the runtime", () => {
    const link = { kind: "maps", value: "Kloosterstraat 18, 2000 Antwerpen" } as const;
    expect(resolveLink(link, {})).toBe("https://www.google.com/maps/search/?api=1&query=Kloosterstraat%2018%2C%202000%20Antwerpen");
    expect(linkTarget(link)).toEqual({ "data-qb-maps": "Kloosterstraat 18, 2000 Antwerpen" });
  });

  it("gives actions a working href and never a new tab", () => {
    expect(resolveLink({ kind: "action", value: "scroll-top" }, {})).toBe("#");
    expect(resolveLink({ kind: "action", value: "back" }, { basePath: "/nl" })).toBe("/nl");
    expect(resolveLink({ kind: "action", value: "nope" }, {})).toBeUndefined();
    expect(linkTarget({ kind: "action", value: "copy", arg: "LUME10", newTab: true })).toEqual({ "data-qb-action": "copy", "data-qb-action-arg": "LUME10", role: "button" });
  });

  it("refuses an unknown action and translates a WhatsApp message", () => {
    const button = registry.get("Button")!;
    expect(button.schema.safeParse({ ...button.defaults, link: { kind: "action", value: "nope" } }).success).toBe(false);
    expect(button.schema.safeParse({ ...button.defaults, link: { kind: "action", value: "share" } }).success).toBe(true);
    const props = { ...button.defaults, id: "b", label: "", link: { kind: "whatsapp", value: "32470", arg: "Hello" } };
    expect(collectTranslatableStrings({ root: { props: {} }, content: [{ type: "Button", props }] }, registry).map((s) => [s.path, s.value])).toEqual([["link.arg", "Hello"]]);
  });
});
