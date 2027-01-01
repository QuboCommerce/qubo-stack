import { hmFroidTheme } from "@qubo/stylekit";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  apply,
  applyTranslations,
  collectTranslatableStrings,
  f,
  instantiate,
  library,
  migrateDocument,
  registry,
  responsiveStyle,
  validateDocument,
  walkFields,
  type DocumentData,
  type SlotNode,
} from "../index";
import { blockCss } from "../library/styles";
import { QuboRender } from "../render";

const doc = (...content: SlotNode[]): DocumentData => ({ root: { props: { title: "Test" } }, content });
const html = (data: DocumentData) => renderToString(<QuboRender registry={registry} data={data} metadata={{ theme: hmFroidTheme }} />);

/** A page as it was stored before values could vary per breakpoint. */
const stored = (): DocumentData =>
  doc({
    type: "Section",
    props: {
      id: "sec", _v: 1, align: "center", gap: "md", minHeight: "50vh",
      section: { width: "wide", spacingTop: "2xl", spacingBottom: "sm" },
      content: [
        { type: "Heading", props: { id: "head", _v: 1, text: "Bonjour", highlight: "jour", size: "4", align: "center" } },
        { type: "Text", props: { id: "text", _v: 1, body: "<p>Corps</p>", size: "1", align: "start" } },
        { type: "ButtonGroup", props: { id: "group", _v: 1, align: "end", buttons: [{ type: "Button", props: { id: "btn", _v: 1, label: "Aller" } }] } },
        { type: "Stack", props: { id: "stack", _v: 1, gap: "xs", align: "right", direction: { base: "column", md: "row" }, items: [] } },
        { type: "Columns", props: { id: "cols", _v: 1, ratio: "2:1", gap: "xl", left: [], right: [] } },
        { type: "Image", props: { id: "img", _v: 1, aspect: "4/3" } },
        { type: "Video", props: { id: "vid", _v: 1, aspect: "1/1" } },
      ],
    },
  });

describe("responsive values", () => {
  it("round-trips every step through the schema and refuses bad ones", () => {
    const { schema } = f.responsive(f.number({ label: "N", min: 1, max: 6 }));
    const all = { base: 1, sm: 2, md: 3, lg: 4, xl: 5, "2xl": 6 };
    expect(schema.parse(all)).toEqual(all);
    expect(schema.parse({ base: 1 })).toEqual({ base: 1 });
    expect(schema.safeParse({ md: 2 }).success).toBe(false);
    expect(schema.safeParse({ base: 1, xl: 9 }).success).toBe(false);
  });

  it("walks all six steps", () => {
    const seen: string[] = [];
    walkFields({ n: f.responsive(f.number({ label: "N" })) }, { n: { base: 1, sm: 2, md: 3, lg: 4, xl: 5, "2xl": 6 } }, (_d, _v, path) => seen.push(path));
    expect(seen).toEqual(["n", "n.base", "n.sm", "n.md", "n.lg", "n.xl", "n.2xl"]);
  });

  it("migrates stored single values, once", () => {
    const { data } = migrateDocument(stored(), registry);
    const section = data.content[0]!.props as Record<string, any>;
    expect(section).toMatchObject({ align: { base: "center" }, gap: { base: "md" }, minHeight: { base: "50vh" } });
    expect(section.section).toMatchObject({ width: { base: "wide" }, spacingTop: { base: "2xl" }, spacingBottom: { base: "sm" } });
    const [head, text, group, stack, cols, img, vid] = section.content.map((n: SlotNode) => n.props);
    expect(head).toMatchObject({ size: { base: "4" }, align: { base: "center" }, decor: { preset: "accent", match: "jour" } });
    expect(text).toMatchObject({ size: { base: "1" }, align: { base: "start" } });
    expect(group.align).toEqual({ base: "end" });
    expect(stack).toMatchObject({ gap: { base: "xs" }, align: { base: "right" }, direction: { base: "column", md: "row" } });
    expect(cols).toMatchObject({ ratio: { base: "2:1" }, gap: { base: "xl" } });
    expect([img.aspect, vid.aspect]).toEqual([{ base: "4/3" }, { base: "1/1" }]);
    expect(validateDocument(data, registry)).toEqual([]);
    expect(migrateDocument(data, registry)).toEqual({ data, changed: false });
  });

  it("upgrades the chrome of every section", () => {
    for (const def of library.filter((d) => d.kind === "section")) {
      const { data } = migrateDocument(doc({ type: def.name, props: { id: "s", _v: 1, section: { width: "full", spacingTop: "none" } } }), registry);
      expect((data.content[0]!.props as Record<string, any>).section, def.name).toMatchObject({ width: { base: "full" }, spacingTop: { base: "none" } });
    }
  });

  it("translates the same before and after migration", () => {
    const strings = collectTranslatableStrings(stored(), registry);
    expect(strings.map((s) => `${s.nodeId}.${s.path}`)).toEqual(expect.arrayContaining(["head.text", "text.body", "btn.label"]));
    const migrated = migrateDocument(stored(), registry).data;
    const translations = strings.map((s) => ({ nodeId: s.nodeId, path: s.path, value: `nl ${s.nodeId}` }));
    const before = migrateDocument(applyTranslations(stored(), registry, translations), registry).data;
    expect(applyTranslations(migrated, registry, translations)).toEqual(before);
    const hashes = new Map(collectTranslatableStrings(migrated, registry).map((s) => [`${s.nodeId}.${s.path}`, s.sourceHash]));
    for (const s of strings) expect(hashes.get(`${s.nodeId}.${s.path}`)).toBe(s.sourceHash);
  });

  it("renders a stored document like its migrated copy, with plain inline styles", () => {
    const out = html(stored());
    expect(out).toBe(html(migrateDocument(stored(), registry).data));
    expect(out).toContain('data-width="wide"');
    expect(out).toContain("gap:var(--qb-gap-md)");
    expect(out.replace(/<style[\s\S]*?<\/style>/g, "")).not.toMatch(/qb-r-(?!justify|items)/);
  });

  it("carries a value up to the next step that is set", () => {
    const { className, style } = responsiveStyle({ text: { base: "center", md: undefined, xl: "end" } });
    expect(className).toBe("qb-r-text");
    expect(style).toEqual({
      "--qb-r-text": "center", "--qb-r-text-sm": "center", "--qb-r-text-md": "initial",
      "--qb-r-text-lg": "initial", "--qb-r-text-xl": "end", "--qb-r-text-2xl": "end",
    });
  });

  it("keeps columns stacked below md, then follows the ratio in effect", () => {
    const out = html(doc(instantiate(registry, "Section", { props: { content: [instantiate(registry, "Columns", { props: { ratio: { base: "1:1", xl: "2:1" } } })] } })));
    expect(out).toContain("--qb-r-columns-sm:minmax(0, 1fr);--qb-r-columns-md:1fr 1fr;--qb-r-columns-lg:1fr 1fr;--qb-r-columns-xl:2fr 1fr;--qb-r-columns-2xl:2fr 1fr");
  });

  it("does not let the steps a nested stack leaves out leak in from its parent", () => {
    for (const step of ["sm", "xl", "2xl"]) expect(blockCss).toContain(`@property --qb-dir-${step} { syntax: "*"; inherits: false; }`);
  });
});

describe("commands on responsive values", () => {
  const page = () => apply(doc(), registry, [
    { op: "add", parent: null, slot: null, type: "Section", id: "sec", props: { content: [], gap: "lg", section: { spacingTop: "none" } } },
  ]).data;
  const run = (data: DocumentData, ...commands: Parameters<typeof apply>[2]) => {
    const res = apply(data, registry, commands);
    expect(res.issues).toEqual([]);
    return res.data.content[0]!.props as Record<string, any>;
  };

  it("reads a bare value as one value for every width", () => {
    const props = page().content[0]!.props as Record<string, any>;
    expect([props.gap, props.section.spacingTop]).toEqual([{ base: "lg" }, { base: "none" }]);
    expect(run(page(), { op: "set", id: "sec", props: { gap: { md: "xl" } } }, { op: "set", id: "sec", props: { gap: "xs" } }).gap).toEqual({ base: "xs" });
  });

  it("sets and resets one step", () => {
    const set = { op: "set", id: "sec", props: { gap: { xl: "2xl" } } } as const;
    expect(run(page(), set).gap).toEqual({ base: "lg", xl: "2xl" });
    expect(run(page(), set, { op: "unset", id: "sec", paths: ["gap.xl"] }).gap).toEqual({ base: "lg", xl: undefined });
  });
});
