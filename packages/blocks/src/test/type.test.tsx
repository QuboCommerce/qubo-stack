import { hmFroidTheme } from "@qubo/stylekit";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { breakPoints, collectTranslatableStrings, hashText, lineBreaks, toPuckFields, type LineBreaks } from "../core";
import { documentFontUses, registry } from "../library";

const text = "Pijnloze laserontharing met Gentle Max Pro Plus Laser";
const breaks = (at: LineBreaks, of = text) => ({ ranges: [{ hash: hashText(of), at }] });
const html = (type: string, props: Record<string, unknown>) => {
  const def = registry.get(type)!;
  return renderToString(def.component({ ...def.defaults, id: "n", ...props, puck: { metadata: { theme: hmFroidTheme } } }) as never);
};
const br = (bps: string) => `<br class="qb-br" data-bp="${bps}"/>`;

describe("line breaks", () => {
  it("offers the end of every word but the last", () => {
    expect(breakPoints("Un  deux trois")).toEqual([2, 8]);
    expect(breakPoints("seul")).toEqual([]);
  });

  it("inherits the smaller breakpoint's breaks until a breakpoint has its own, even an empty list", () => {
    expect(lineBreaks(text, breaks({ md: [23, 38], xl: [23], "2xl": [] }))).toEqual([
      { offset: 23, at: ["md", "lg", "xl"] },
      { offset: 38, at: ["md", "lg"] },
    ]);
  });

  it("ignores offsets outside the text", () => {
    expect(lineBreaks(text, breaks({ base: [0, 23, text.length, 999] })).map((b) => b.offset)).toEqual([23]);
  });

  it("renders a br per break and hands wrapping over at those breakpoints", () => {
    const out = html("Heading", { text, breaks: breaks({ md: [23, 38] }) });
    expect(out).toContain(`Pijnloze laserontharing${br("md lg xl 2xl")} met Gentle Max${br("md lg xl 2xl")} Pro Plus Laser`);
    expect(out).toContain('data-lines="md lg xl 2xl"');
    expect(out).not.toContain("text-wrap");
  });

  it("falls back to balanced lines once the text changed", () => {
    const out = html("Heading", { text: `${text}!`, breaks: breaks({ md: [23] }) });
    expect(out).not.toContain("qb-br");
    expect(out).toContain("text-wrap:balance");
    expect(out).toBe(html("Heading", { text: `${text}!` }));
  });

  it("breaks inside, before and after a highlight without splitting it", () => {
    const decor = { preset: "accent", match: "met Gentle Max", ranges: [] };
    const out = html("Heading", { text, decor, breaks: breaks({ base: [23, 27, 38] }) });
    const all = br("base sm md lg xl 2xl");
    expect(out).toContain(`Pijnloze laserontharing${all} <span class="qb-decor" data-decor="accent" data-decor-kind="color">met${all} Gentle Max</span>${all} Pro Plus Laser`);
  });

  it("composes section titles and eyebrows, and is never sent to translation", () => {
    const def = registry.get("Faq")!;
    const header = { ...(def.defaults as unknown as { header: object }).header, title: text, breaks: breaks({ md: [23] }) };
    expect(html(def.name, { header })).toContain(br("md lg xl 2xl"));
    expect(html("Eyebrow", { text, breaks: breaks({ md: [23] }) })).toContain(br("md lg xl 2xl"));
    const data = { root: { props: {} }, content: [{ type: "Heading", props: { ...registry.get("Heading")!.defaults, id: "h", text, breaks: breaks({ md: [23] }) } }] };
    expect(collectTranslatableStrings(data, registry).map((s) => s.path)).toEqual(["text"]);
  });
});

describe("type settings", () => {
  it("prints nothing while everything follows the theme", () => {
    for (const type of ["Heading", "Text", "Eyebrow"]) expect(html(type, {})).not.toMatch(/qb-t-|data-text-shadow/);
    expect(html("Button", {})).not.toContain("--qb-btn-font");
  });

  it("sets weight, italic, tone, spacing and shadow on every text element", () => {
    const props = { weight: "600", italic: "on", tone: "70", tracking: "tight", leading: "snug", shadow: "soft" };
    for (const type of ["Heading", "Text", "Eyebrow"]) {
      const out = html(type, { ...props, ...(type === "Text" ? { body: "x" } : {}) });
      expect(out, type).toContain('data-text-shadow="soft"');
      for (const v of ["--qb-t-weight:600", "--qb-t-style:italic", "--qb-t-tone:70%", "--qb-t-tracking:-0.025em", "--qb-t-leading:1.375"]) expect(out, `${type} ${v}`).toContain(v);
    }
  });

  it("spaces letters wider and lets a heading be as small as body copy", () => {
    expect(html("Text", { tracking: { base: "wider", lg: "widest" } })).toMatch(/--qb-t-tracking-base:0\.05em.*--qb-t-tracking-lg:0\.1em/);
    expect(html("Heading", { text, size: { base: "-1" } })).toContain("var(--qb-step-n1");
  });

  it("offers the theme's text shadows", () => {
    const theme = { ...hmFroidTheme, shape: { ...hmFroidTheme.shape, textShadows: [{ id: "soft", name: "Soft" }] } } as unknown as typeof hmFroidTheme;
    const field = toPuckFields(registry.get("Heading")!.fields, "editor", { theme, audience: "merchant" }).shadow as { options: { value: string }[] };
    expect(field.options.map((o) => o.value)).toEqual(["", "soft"]);
  });

  it("lists the font cuts a page needs beyond the theme's", () => {
    const node = (type: string, props: object) => ({ type, props: { ...registry.get(type)!.defaults, id: type, ...props } });
    const data = { root: { props: {} }, content: [node("Heading", { italic: "on" }), node("Text", { weight: "300" }), node("Eyebrow", {})] };
    expect(documentFontUses(data, registry, hmFroidTheme)).toEqual([
      { role: "heading", weight: hmFroidTheme.typeset.roles.heading.weight, italic: true },
      { role: "body", weight: 300, italic: false },
    ]);
  });
});

describe("button trail", () => {
  it("ties the arrow to the last word and keeps it from screen readers", () => {
    expect(html("Button", { label: "Plan je intake", trail: "arrow" })).toContain('<span>Plan je intake<span class="qb-button-trail" aria-hidden="true">\u00a0\u2192</span></span>');
    expect(html("Button", { label: "Plan je intake" })).toContain("<span>Plan je intake</span>");
  });
});
