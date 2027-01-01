import { describe, expect, it } from "bun:test";
import { renderToString } from "react-dom/server";
import { registry } from "../library";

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
