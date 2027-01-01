/** Run from the repo root: `bun test scripts/sites`. */
import { describe, expect, it } from "vitest";
import { apply, outline, registry, validateDocument, type DocumentData } from "@qubo/blocks";
import { addCommands, block, section } from "./build";

const empty: DocumentData = { root: { props: { title: "Wooster" } }, content: [] };
const chrome = (o: Record<string, unknown>) => ({ section: { entrance: "inherit", ...o } });
const cut = { assetId: "asset-1", url: "/api/media/asset-1.webp", alt: "Armoire deux portes", width: 900, height: 1600 };

/** The Wooster home page in structure: hero, range grid, spec sheet, map and quote form. */
const woosterHome = () => [
  section(
    "Section",
    { align: "left", ...chrome({ scheme: "paper", width: "wide", spacingTop: "2xl", background: { gradient: "cold-light" }, entrance: "none" }) },
    [
      block("Columns", { ratio: "3:2", gap: "xl", alignItems: "center", reverseOnMobile: false }, {
        left: [
          block("Eyebrow", { text: "Pour les cuisines professionnelles", look: "text", align: "inherit" }),
          block("Heading", { text: "Armoires réfrigérées", level: "h1", size: "4", font: "display" }),
          block("Text", { body: "<p>Des armoires à une ou deux portes.</p>" }),
          block("ButtonGroup", { align: "start", gap: "xs" }, [
            block("Button", { label: "Demander un devis", link: { kind: "url", value: "/#devis" }, emphasis: "primary" }),
            block("Button", { label: "Voir la gamme", link: { kind: "url", value: "/#gamme" }, emphasis: "ghost" }),
          ]),
        ],
        right: [block("Image", { image: cut, fit: "contain", priority: true, annotations: [{ label: "Portes pleines", x: 41, y: 45, side: "left" }] })],
      }),
    ],
    { id: "hero" },
  ),
  section("Section", { align: "left", ...chrome({ scheme: "paper", width: "wide", anchorId: "gamme" }) }, [
    block("Heading", { text: "Quatre modèles pour la cuisine", size: "4", font: "display" }),
    block(
      "Grid",
      { columns: { base: 2, md: 2, lg: 4 }, gap: "md" },
      ["Armoire une porte", "Armoire deux portes"].map((title) =>
        block("Card", { image: null, look: "corner", padding: "sm", hover: "none" }, [
          block("Image", { image: cut, fit: "contain", aspect: "4/5", zoom: true }),
          block("Icon", { icon: "glyph:two-doors", size: "md", tone: "primary", framed: false }),
          block("Heading", { text: title, level: "h3", size: "2" }),
        ]),
      ),
    ),
  ]),
  section("Section", chrome({ scheme: "stone", anchorId: "baker-800" }), [
    block("Specs", { title: "Fiche technique", rows: [{ label: "Volume net", value: "612 L" }], values: "mono", columns: "1" }),
  ]),
  section("Map", { header: { title: "HM Froid, Anderlecht", align: "start" }, address: "Anderlecht", height: "md", ...chrome({ scheme: "stone" }) }),
  section("ContactForm", {
    header: { title: "Demander un devis" },
    fields: [{ label: "Nom", name: "name", type: "text", required: true, width: "half", options: "" }],
    formKey: "contact",
    ...chrome({ scheme: "deep", anchorId: "devis" }),
  }),
];

describe("site script builder", () => {
  it("builds the Wooster home page into a valid document", () => {
    const { data, issues } = apply(empty, registry, addCommands(woosterHome()));
    expect(issues).toEqual([]);
    expect(validateDocument(data, registry)).toEqual([]);
    expect(data.content.map((n) => n.type)).toEqual(["Section", "Section", "Section", "Map", "ContactForm"]);
    const [hero] = outline(data, registry);
    expect(hero!.id).toBe("hero");
    expect(hero!.children.content!.map((n) => n.type)).toEqual(["Columns"]);
    expect(hero!.children.content![0]!.children.left!.map((n) => n.summary)).toEqual(["Pour les cuisines professionnelles", "Armoires réfrigérées", "Des armoires à une ou deux portes.", ""]);
  });

  it("rebuilds a page in one batch", () => {
    const first = apply(empty, registry, addCommands(woosterHome())).data;
    const again = apply(first, registry, [...first.content.map((n) => ({ op: "remove" as const, id: n.props.id! })), ...addCommands(woosterHome())]);
    expect(again.issues).toEqual([]);
    expect(again.data.content).toHaveLength(5);
  });

  it("explains a misplaced block when the script is written", () => {
    expect(() => section("Heading")).toThrow("not a section");
    expect(() => block("Columns", {}, [block("Text")])).toThrow("left, right");
    expect(() => block("Heading", {}, [block("Text")])).toThrow("no slot");
  });

  it("builds the blocks inside list items, however deep", () => {
    const panel = (text: string) => block("Stack", {}, [block("Heading", { text }, undefined, { id: text })]);
    for (const tabs of [
      block("Tabs", { tabs: [{ label: "One", content: [panel("a")] }, { label: "Two", content: [panel("b"), { type: "Text", props: { body: "<p>c</p>" } }] }] }),
      block("Tabs", { tabs: [{ label: "One" }, { label: "Two" }] }, { "tabs.0.content": [panel("a")], "tabs.1.content": [panel("b"), block("Text", { body: "<p>c</p>" })] }),
    ]) {
      const { data, issues } = apply(empty, registry, addCommands([section("Section", {}, [tabs])]));
      expect(issues).toEqual([]);
      const children = outline(data, registry)[0]!.children.content![0]!.children;
      expect(children["tabs.0.content"]!.map((n) => [n.type, n.children.items?.map((h) => h.id)])).toEqual([["Stack", ["a"]]]);
      expect(children["tabs.1.content"]!.map((n) => n.type)).toEqual(["Stack", "Text"]);
    }
  });

  it("fills the list of a block that names only the slots of its items", () => {
    const { data } = apply(empty, registry, addCommands([section("Section", {}, [block("Tabs", {}, { "tabs.0.content": [block("Heading", { text: "A" })] })])]));
    const [tabs] = (data.content[0]!.props as { content: { props: { tabs: { label: string }[] } }[] }).content;
    expect(tabs!.props.tabs).toHaveLength((registry.get("Tabs")!.defaults as { tabs: unknown[] }).tabs.length);
  });
});
