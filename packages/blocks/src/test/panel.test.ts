import { builtInThemes } from "@qubo/stylekit";
import { describe, expect, it } from "bun:test";
import { f, filterPanel, fixedLineTexts, getPath, groupSummary, hashText, isChanged, isHiddenAt, itemSummary, nodeSummary, pageFields, panelOf, panelPaths, panelTabs, sectionChromeFields, setPath, visibleFields, type FieldMap, type SummaryContext } from "../core";
import { library, registry } from "../library";

const theme = builtInThemes[0]!;
const ctx: SummaryContext = { theme, breakpoint: "base", audience: "builder", words: { off: (l) => `${l} off`, items: (n) => `${n} items` } };
const defaults = (name: string) => structuredClone(registry.get(name)!.defaults) as Record<string, unknown>;
const all = (fields: FieldMap, audience: "merchant" | "builder") => {
  const panel = panelOf(fields, audience);
  return panelTabs.flatMap((t) => panel[t]);
};

describe("panel tabs", () => {
  it("place every field of every block exactly once, whatever the audience", () => {
    for (const fields of [pageFields as FieldMap, ...library.map((b) => b.fields as FieldMap)]) {
      for (const audience of ["merchant", "builder"] as const) {
        const placed = panelPaths(all(fields, audience), audience);
        expect(new Set(placed).size).toBe(placed.length);
        expect(placed.sort()).toEqual(panelPaths(visibleFields(fields, audience), audience).sort());
      }
    }
  });

  it("put section settings after the block's own, and Fine-tune last on Layout", () => {
    const panel = panelOf(registry.get("Hero")!.fields, "builder");
    const layout = panel.layout.map((x) => x.path);
    expect(layout[0]).toBe("layout");
    expect(layout.indexOf("section.width")).toBeGreaterThan(layout.indexOf("minHeight"));
    expect(layout.at(-1)).toBe("tune");
    expect(panel.advanced.map((x) => x.path)).toContain("css");
  });

  it("keep builder fields from merchants, also inside groups", () => {
    const merchant = panelPaths(all(registry.get("Hero")!.fields, "merchant"), "merchant");
    expect(merchant).not.toContain("css");
    expect(merchant).not.toContain("section.locked");
    expect(merchant.some((p) => p.startsWith("section.art"))).toBe(false);
  });
});

describe("changed values", () => {
  it("counts nothing as changed on a fresh block", () => {
    for (const def of library) {
      const props = structuredClone(def.defaults) as Record<string, unknown>;
      const rows = filterPanel(panelOf(def.fields, "builder"), { query: "", changedOnly: true, audience: "builder", props, base: def.defaults });
      expect(`${def.name}: ${rows.map((r) => r.path).join()}`).toBe(`${def.name}: `);
    }
  });

  it("ignores empty values written by the controls", () => {
    expect(isChanged(f.media(), { url: "", alt: "" }, { alt: "" })).toBe(false);
    expect(isChanged(f.link(), { kind: "url", value: "", newTab: false }, { kind: "url", value: "" })).toBe(false);
    expect(isChanged(f.tune(), { base: {} }, undefined)).toBe(false);
    expect(isChanged(f.css(), "  ", undefined)).toBe(false);
  });

  it("sees a width of its own and compares with what the block starts with", () => {
    const def = f.responsive(f.number({ default: 1 }));
    expect(isChanged(def, { base: 1, md: 1 }, { base: 1 })).toBe(true);
    expect(isChanged(def, { base: 1, md: 2 }, { base: 1, md: 2 })).toBe(false);
  });

  it("lists changed leaves of groups with their crumbs", () => {
    const def = registry.get("Hero")!;
    const props = setPath(setPath(defaults("Hero"), "section.edges.top", "wave"), "section.width", { base: "wide" });
    const rows = filterPanel(panelOf(def.fields, "builder"), { query: "", changedOnly: true, audience: "builder", props, base: def.defaults });
    expect(rows.map((r) => [r.path, r.tab, r.crumbs])).toEqual([
      ["section.width", "layout", []],
      ["section.edges.top", "style", ["Edges"]],
    ]);
  });
});

describe("search", () => {
  const search = (block: string, query: string) => {
    const def = registry.get(block)!;
    return filterPanel(panelOf(def.fields, "builder"), { query, changedOnly: false, audience: "builder", props: def.defaults, base: def.defaults, alias: (d) => (d.kind === "tune" ? ["Offset X"] : []) });
  };
  it("looks in every tab and inside groups", () => {
    expect(search("Hero", "edge h").map((r) => [r.path, r.crumbs])).toEqual([["section.edges.height", ["Edges"]]]);
  });
  it("shows a whole group when its own name matches", () => {
    expect(search("Hero", "background").map((r) => r.path)).toContain("section.background");
  });
  it("finds Fine-tune by the name of one of its controls", () => {
    expect(search("Hero", "offset x").map((r) => r.path)).toEqual(["tune"]);
  });
  it("finds a field by its key when the label says something else", () => {
    const fields: FieldMap = { radius: f.text({ label: "Corners" }) };
    const rows = filterPanel(panelOf(fields, "builder"), { query: "radius", changedOnly: false, audience: "builder", props: {}, base: {} });
    expect(rows.map((r) => r.path)).toEqual(["radius"]);
  });
});

describe("texts with fixed lines", () => {
  const fields: FieldMap = { title: f.text(), titleBreaks: f.breaks("title"), header: f.group({ heading: f.text(), lines: f.breaks("heading") }) };
  const at = (text: string) => ({ ranges: [{ hash: hashText(text), at: { md: [3] } }] });
  it("finds them at the top and inside groups, until the text changes", () => {
    const props = { title: "One two", titleBreaks: at("One two"), header: { heading: "Six ten", lines: at("Six ten") } };
    expect(fixedLineTexts(fields, props).map((x) => x.path)).toEqual(["title", "header.heading"]);
    expect(fixedLineTexts(fields, { ...props, title: "Other text" }).map((x) => x.path)).toEqual(["header.heading"]);
    expect(fixedLineTexts(fields, {})).toEqual([]);
  });
});

describe("summaries", () => {
  it("says what a collapsed group holds, and nothing when it was not touched", () => {
    const edges = sectionChromeFields.edges;
    expect(groupSummary(edges.fields, edges.default, edges.default, ctx)).toBe("");
    expect(groupSummary(edges.fields, { top: "wave", bottom: "none", height: "xl" }, edges.default, ctx)).toBe("Wave, xl");
    const corners = sectionChromeFields.corners;
    expect(groupSummary(corners.fields, { top: false, bottom: true }, corners.default, ctx)).toBe("Round the top off");
  });

  it("names a list item by its summary field, without markup", () => {
    const item = { icon: f.icon(), label: f.text(), body: f.richtext() };
    expect(itemSummary(item, "label", { label: "New" }, ctx)).toBe("New");
    expect(itemSummary(item, "body", { body: "<p>One &amp; two</p>" }, ctx)).toBe("One & two");
    expect(itemSummary(item, "label", { label: "" }, ctx)).toBe("");
  });

  it("names a section by the heading inside it", () => {
    const heading = { type: "Heading", props: { id: "h", text: "Opening hours" } };
    const text = { type: "Text", props: { id: "t", body: "<p>Hello</p>" } };
    expect(nodeSummary({ type: "Section", props: { id: "s", content: [{ type: "Stack", props: { id: "k", items: [text, heading] } }] } }, registry)).toBe("Opening hours");
    expect(nodeSummary(text, registry)).toBe("Hello");
    expect(nodeSummary({ type: "Heading", props: { id: "m", text: "Good equipment.\n*For a service\n[that runs.]*" } }, registry)).toBe("Good equipment. For a service that runs.");
  });

  it("knows at which widths a block is hidden", () => {
    const props = { section: { hideOn: { tablet: true } }, tune: { base: {}, xl: { hide: true } } };
    expect((["base", "sm", "md", "lg", "xl", "2xl"] as const).map((bp) => isHiddenAt(props, bp))).toEqual([false, false, true, false, true, true]);
    expect(getPath(props, "section.hideOn.tablet")).toBe(true);
  });
});
