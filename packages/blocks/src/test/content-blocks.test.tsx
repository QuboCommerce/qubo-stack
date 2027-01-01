import { describe, expect, it } from "bun:test";
import { renderToString } from "react-dom/server";
import { blockCss, registry } from "../library";

const render = (name: string, props: Record<string, unknown> = {}, puck: Record<string, unknown> = {}) => {
  const def = registry.get(name)!;
  return renderToString(def.component({ ...def.defaults, id: "t", ...props, puck: { metadata: {}, ...puck } }) as never);
};

describe("Accordion", () => {
  const items = [{ title: "One", content: "<p>1</p>" }, { title: "Two", content: "<p>2</p>" }];
  const count = (html: string, re: RegExp) => html.match(re)?.length ?? 0;

  it("closes the others through a shared name, unless several may be open", () => {
    expect(count(render("Accordion", { items }), /<details[^>]* name="t"/g)).toBe(2);
    expect(render("Accordion", { items, allowMultiple: true })).not.toContain("name=");
  });

  it("starts closed, or with only the first item open", () => {
    expect(render("Accordion", { items })).not.toContain("open=");
    expect(render("Accordion", { items, openFirst: true })).toMatch(/^<div[^>]*><details[^>]* open=""/);
    expect(count(render("Accordion", { items, openFirst: true }), /open=""/g)).toBe(1);
  });

  it("shows every answer on the canvas, where nothing may toggle", () => {
    const html = render("Accordion", { items }, { isEditing: true });
    expect(count(html, /open=""/g)).toBe(2);
    expect(html).not.toContain("name=");
  });

  it("is what the FAQ section renders, with the FAQ's own hooks and structured data", () => {
    const html = render("Faq", { items: [{ question: "Why?", answer: "Because." }] });
    expect(html).toContain('<details class="qb-accordion-item qb-faq-item" name="t"><summary><span>Why?</span>');
    expect(html).toContain('<p class="qb-muted" style="white-space:pre-line">Because.</p></details>');
    expect(html).toContain('"acceptedAnswer":{"@type":"Answer","text":"Because."}');
  });
});

describe("Table", () => {
  const columns = [{ label: "Name", align: "start" }, { label: "Price", align: "end" }];
  const rows = [{ cells: [{ text: "Arm" }, { text: "€ 40" }, { text: "extra" }] }, { cells: [{ text: "Leg" }] }];
  const body = (html: string) => html.slice(html.indexOf("<tbody"));

  it("keeps every row as wide as the columns, whatever its cells", () => {
    const html = render("Table", { columns, rows });
    expect(html.match(/role="cell"/g)).toHaveLength(4);
    expect(html).not.toContain("extra");
  });

  it("labels each cell for the phone cards, only when there are headings", () => {
    expect(body(render("Table", { columns, rows }))).toContain('data-align="end" data-label="Price">€ 40</td>');
    expect(render("Table", { columns, rows, header: "none" })).not.toMatch(/data-label|<thead/);
  });

  it("turns the first column into row headings", () => {
    expect(body(render("Table", { columns, rows, rowHeader: true }))).toMatch(/^<tbody[^>]*><tr[^>]*><th role="rowheader" scope="row" data-align="start">Arm<\/th>/);
  });
});

describe("Callout", () => {
  it("names its tone in the language of the page, with the tone's icon or its own", () => {
    const html = render("Callout", { tone: "warning" }, { metadata: { locale: "nl-BE" } });
    expect(html).toContain('role="note" aria-label="Let op"');
    expect(html).toContain("lucide-triangle-alert");
    expect(render("Callout", { tone: "warning", icon: "flame" })).toContain("lucide-flame");
    expect(render("Callout", { showIcon: false })).not.toContain("<svg");
  });
});

describe("Tabs tiles", () => {
  const tabs = [{ label: "Terms of service", shortLabel: "Terms", icon: "file-text", anchor: "" }, { label: "Cookies", shortLabel: "", icon: "", anchor: "" }].map((t) => ({ ...t, content: () => null }));

  it("carries the columns on the tab list, and only for tiles", () => {
    expect(render("Tabs", { tabs, style: "tiles", columns: { base: 2, lg: 5 } })).toMatch(/role="tablist"[^>]*style="--qb-cols:2;--qb-cols-md:2;--qb-cols-lg:5/);
    expect(render("Tabs", { tabs })).not.toContain("--qb-cols");
  });

  it("adds a phone label and an icon only to the tabs that have one", () => {
    const html = render("Tabs", { tabs });
    expect(html).toContain('<span class="qb-tabs-short">Terms</span><span class="qb-tabs-full">Terms of service</span></button>');
    expect(html).toContain('aria-selected="false">Cookies</button>');
  });
});

describe("SocialLinks tiles", () => {
  const items = [{ platform: "facebook", url: "qubo", label: "", icon: "" }, { platform: "email", url: "a@b.be", label: "Write us", icon: "" }];

  it("colours networks by brand and leaves e-mail to the theme", () => {
    const html = render("SocialLinks", { items, look: "tiles" });
    expect(html).toContain('<span class="qb-social-tile" style="background:#1877f2">');
    expect(html).toContain('<span class="qb-social-tile"><svg');
    expect(html).toContain("<span>Write us</span>");
  });
});

describe("Gallery spotlight", () => {
  const image = (name: string, width = 800, height = 600) => ({ image: { assetId: "", url: `https://x.be/${name}.jpg`, alt: name, width, height }, caption: "" });
  const images = [image("a"), image("b", 600, 900), image("c")];

  it("shows the first picture and links every thumbnail to its file", () => {
    const html = render("Gallery", { images, layout: "spotlight" });
    expect(html.match(/<li hidden=""/g)).toHaveLength(2);
    expect([...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1])).toEqual(["a", "b", "c"].map((n) => `https://x.be/${n}.jpg`));
    expect(html.match(/aria-current/g)).toHaveLength(1);
  });

  it("makes the frame as tall as the tallest picture unless a ratio is chosen", () => {
    expect(render("Gallery", { images, layout: "spotlight", aspect: "auto" })).toContain("--qb-spotlight-frame:0.667");
    expect(render("Gallery", { images, layout: "spotlight", aspect: "4/3" })).toContain("--qb-spotlight-frame:4/3");
  });

  it("gives a whole picture its own shape to fill the frame with, however small the file", () => {
    const small = [image("a", 200, 100)];
    expect(render("Gallery", { images: small, layout: "spotlight", aspect: "auto" })).toMatch(/<button[^>]*><img[^>]*--qb-ratio:2"/);
    expect(render("Gallery", { images: small, layout: "spotlight", aspect: "4/3" })).not.toContain("--qb-ratio");
    expect(blockCss).toContain("width: min(100cqw, 100cqh * var(--qb-ratio))");
  });

  it("leaves out missing pictures on the site, and the row for a single one", () => {
    const html = render("Gallery", { images: [{ image: null, caption: "" }, image("a")], layout: "spotlight" });
    expect(html).toContain("a.jpg");
    expect(html).not.toMatch(/<li hidden|qb-spotlight-thumbs/);
  });
});
