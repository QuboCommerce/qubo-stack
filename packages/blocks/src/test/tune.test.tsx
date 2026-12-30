import { hmFroidTheme } from "@qubo/stylekit";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  apply,
  checkDocument,
  cleanTune,
  collectCustomCss,
  instantiate,
  library,
  migrateDocument,
  nodeCss,
  registry,
  sanitizeCss,
  toJsonSchema,
  toPuckConfig,
  tuneAt,
  tuneCss,
  validateDocument,
  type DocumentData,
  type FieldMap,
  type SlotNode,
} from "../index";
import { QuboRender } from "../render";

const node = (type: string, id: string, props: Record<string, unknown> = {}): SlotNode => ({ type, props: { ...instantiate(registry, type).props, ...props, id } });
const doc = (...content: SlotNode[]): DocumentData => ({ root: { props: {} }, content });
const html = (data: DocumentData) => renderToString(<QuboRender registry={registry} data={data} metadata={{ theme: hmFroidTheme }} />);

describe("tune css", () => {
  it("writes base rules, then one media block per overridden breakpoint", () => {
    const css = tuneCss("[n]", { base: { x: -12, width: { v: 50, u: "%" } }, lg: { y: 4, order: 2 }, xl: { mt: -40, ml: "auto" } });
    expect(css.split("\n")).toEqual([
      "[n] { translate: -12px 0; width: 50% !important; }",
      "@media (min-width: 1024px) { [n] { translate: -12px 4px; order: 2 !important; } }",
      "@media (min-width: 1280px) { [n] { margin-block-start: -40px !important; margin-inline-start: auto !important; } }",
    ]);
  });

  it("uses the individual transform properties", () => {
    const css = tuneCss("[n]", { base: { scale: 1.2, rotate: -8, origin: "top-left", z: 3, opacity: 0.5, minHeight: { v: 80, u: "svh" } } });
    expect(css).toBe("[n] { scale: 1.2; rotate: -8deg; transform-origin: top left; min-height: 80svh !important; position: relative; z-index: 3 !important; opacity: 0.5; }");
    expect(css).not.toContain("transform:");
  });

  it("hides by width range, so showing again higher up needs no display value", () => {
    expect(tuneCss("[n]", { base: {}, md: { hide: true } })).toBe("@media (min-width: 768px) { [n] { display: none !important; } }");
    expect(tuneCss("[n]", { base: { hide: true }, lg: { hide: false } })).toBe("@media (max-width: 1023.98px) { [n] { display: none !important; } }");
    expect(tuneCss("[n]", { base: {}, sm: { hide: true }, md: {}, xl: { hide: false }, "2xl": { hide: true } }).split("\n")).toEqual([
      "@media (min-width: 640px) and (max-width: 1279.98px) { [n] { display: none !important; } }",
      "@media (min-width: 1536px) { [n] { display: none !important; } }",
    ]);
    expect(tuneCss("[n]", { base: { hide: true } })).toBe("[n] { display: none !important; }");
  });

  it("reads a key from the nearest step below and stores nothing when empty", () => {
    expect(tuneAt({ base: { x: 1, y: 2 }, md: { x: 5 } }, "lg")).toEqual({ x: 5, y: 2 });
    expect(cleanTune({ base: { x: undefined }, md: {} })).toBeUndefined();
    expect(cleanTune({ base: {}, md: { x: 3, y: undefined } })).toEqual({ base: {}, md: { x: 3 } });
  });
});

describe("tune bounds", () => {
  const issues = (tune: unknown) => validateDocument(doc(node("Heading", "h", { tune })), registry).map((i) => i.path);
  it("accepts values inside the bounds", () => {
    expect(issues({ base: { x: -600, scale: 3, order: -9, z: 50, ml: "auto", width: { v: 4000, u: "vw" }, minHeight: { v: 100, u: "svh" } }, "2xl": { hide: true } })).toEqual([]);
  });
  it.each([
    ["x", { x: 601 }],
    ["scale", { scale: 0.1 }],
    ["rotate", { rotate: 181 }],
    ["mt", { mt: -401 }],
    ["order", { order: 1.5 }],
    ["z", { z: 51 }],
    ["opacity", { opacity: 1.2 }],
    ["width", { width: { v: 4001, u: "px" } }],
    ["width unit", { width: { v: 10, u: "em" } }],
    ["minHeight unit", { minHeight: { v: 10, u: "%" } }],
    ["unknown key", { color: "red" }],
  ])("refuses %s out of bounds", (_name, base) => {
    expect(issues({ base })).not.toEqual([]);
  });
});

describe("css box sanitiser", () => {
  it.each([
    "color: red; & h2 { margin: 0 }",
    "@media (min-width: 768px) { & img { filter: grayscale(1) } }",
    "background: url(/api/media/abc/hero.webp)",
    'background: url("data:image/png;base64,AAAA")',
    "/* note */ & img { filter: grayscale(1) }",
    "",
  ])("accepts %s", (text) => {
    expect(sanitizeCss(text).ok).toBe(true);
  });
  it.each([
    "} body { display: none",
    "& h2 { color: red",
    "color: red; </style><script>alert(1)</script>",
    "@import url(/api/media/x.css);",
    '@charset "utf-8";',
    "width: expression(alert(1))",
    "background: url(javascript:alert(1))",
    "behavior: url(/api/media/x.htc)",
    "background: url(https://evil.example/x.png)",
    "background: url(data:text/html,hi)",
    "background: u\\72l(https://evil.example/x.png)",
    'background: image-set("https://evil.example/x.png" 1x)',
    'content: "unclosed',
    "color: red /* unclosed",
    "x".repeat(4001),
  ])("rejects %s", (text) => {
    expect(sanitizeCss(text).ok).toBe(false);
  });
  it("turns a rejected box into a field issue on save", () => {
    const issues = validateDocument(doc(node("Heading", "h", { css: "} body { display: none" })), registry);
    expect(issues).toEqual([{ nodeId: "h", type: "Heading", path: "css", message: "Braces are not balanced", rule: "value" }]);
  });
});

describe("node stylesheet", () => {
  const mixed = () =>
    doc(
      node("Section", "sec", {
        tune: { base: { mb: -40 } },
        content: [
          node("Stack", "stack", {
            items: [
              node("Heading", "plain"),
              node("Image", "img", { tune: { base: {}, lg: { x: -12 } }, css: "& img { filter: grayscale(1) }" }),
              node("Text", "bad", { css: "} body { display: none" }),
              { type: "Text", props: { tune: { base: { x: 4 } } } },
            ],
          }),
        ],
      }),
    );

  it("covers tuned nodes at any depth, drops bad boxes and reports nodes without an id", () => {
    const problems: string[] = [];
    const css = nodeCss(mixed(), registry, (p) => problems.push(`${p.type} ${p.nodeId}: ${p.message}`));
    expect(css.split("\n")).toEqual([
      '[data-qb-node="sec"] { margin-block-end: -40px !important; }',
      '@media (min-width: 1024px) { [data-qb-node="img"] { translate: -12px 0; } }',
      '[data-qb-node="img"] { & img { filter: grayscale(1) } }',
    ]);
    expect(problems).toEqual(["Text bad: Custom CSS dropped: Braces are not balanced", "Text null: Node has no id; its fine-tune and CSS are skipped"]);
    expect(nodeCss(doc(node("Heading", "h")), registry)).toBe("");
    expect(nodeCss(doc(node("Heading", 'x"] {} </style>', { tune: { base: { x: 1 } } })), registry)).toBe("");
  });

  it("lists CSS boxes for the Doctor", () => {
    expect(collectCustomCss(mixed(), registry)).toEqual([
      { nodeId: "img", type: "Image", label: "Image", bytes: 30 },
      { nodeId: "bad", type: "Text", label: "Text", bytes: 22 },
    ]);
  });
});

describe("node handle", () => {
  it("is written on the storefront only for tuned nodes, on the root element", () => {
    const untouched = html(doc(node("Section", "sec", { content: [node("Stack", "stack", { items: [node("Heading", "h"), node("Heading", "plain")] })] })));
    expect(untouched).not.toContain("data-qb-node");

    const tuned = html(
      doc(
        node("Section", "sec", {
          css: "color: red",
          content: [node("Stack", "stack", { tune: { base: { order: 1 } }, items: [node("Heading", "h", { tune: { base: { hide: true } } }), node("Heading", "plain")] })],
        }),
      ),
    );
    expect(tuned).toMatch(/<section data-qb-node="sec"/);
    expect(tuned).toMatch(/<div[^>]*class="qb-stack[^>]*data-qb-node="stack"|<div[^>]*data-qb-node="stack"[^>]*class="qb-stack/);
    expect(tuned).toMatch(/<h2 data-qb-node="h"/);
    expect(tuned.match(/data-qb-node/g)).toHaveLength(3);
    // Same markup apart from the attribute.
    expect(tuned.replace(/ data-qb-node="[^"]*"/g, "")).toBe(untouched);
  });

  it("gives every block the two node fields without touching stored documents", () => {
    for (const def of library) {
      const fields: FieldMap = def.fields;
      expect(fields.tune?.kind, def.name).toBe("tune");
      expect(fields.css?.meta.audience, def.name).toBe("builder");
      expect(JSON.parse(JSON.stringify(def.defaults))).not.toHaveProperty("tune");
      expect(JSON.parse(JSON.stringify(def.defaults))).not.toHaveProperty("css");
    }
    const stored = doc({ type: "Heading", props: { ...JSON.parse(JSON.stringify(instantiate(registry, "Heading").props)), id: "h" } });
    expect(migrateDocument(stored, registry).changed).toBe(false);
  });

  it("registers every block inline, and hides the CSS box from merchants and from the AI", () => {
    const merchant = toPuckConfig(registry, { mode: "editor", fieldContext: { audience: "merchant" } });
    const builder = toPuckConfig(registry, { mode: "editor", fieldContext: { audience: "builder" } });
    for (const [name, c] of Object.entries(merchant.components)) {
      expect((c as { inline?: boolean }).inline, name).toBe(true);
      expect(Object.keys(c.fields ?? {}), name).toContain("tune");
      expect(Object.keys(c.fields ?? {}), name).not.toContain("css");
      expect(Object.keys(builder.components[name]!.fields ?? {}), name).toContain("css");
    }
    const schema = JSON.stringify(toJsonSchema(registry));
    expect(schema).toContain('"tune"');
    expect(schema).not.toContain('"css"');
  });
});

describe("commands", () => {
  const page = () => doc(node("Section", "sec", { content: [node("Heading", "h")] }));
  const merchant = { audience: "merchant" as const };

  it("lets a merchant set and reset a fine-tune", () => {
    const set = apply(page(), registry, [{ op: "set", id: "h", props: { tune: { base: {}, lg: { x: -12 } } } }], merchant);
    expect(set.issues).toEqual([]);
    expect(nodeCss(set.data, registry)).toBe('@media (min-width: 1024px) { [data-qb-node="h"] { translate: -12px 0; } }');
    const unset = apply(set.data, registry, [{ op: "unset", id: "h", paths: ["tune"] }], merchant);
    expect(unset.issues).toEqual([]);
    expect(nodeCss(unset.data, registry)).toBe("");
    expect(apply(page(), registry, [{ op: "set", id: "h", props: { tune: { base: { x: 9000 } } } }], merchant).issues).not.toEqual([]);
  });

  it("refuses the CSS box for a merchant and for anyone when denied", () => {
    const command = { op: "set" as const, id: "h", props: { css: "color: red" } };
    expect(apply(page(), registry, [command], merchant).issues.map((i) => i.rule)).toEqual(["audience"]);
    expect(apply(page(), registry, [command], { audience: "builder", deny: ["css"] }).issues.map((i) => i.rule)).toEqual(["deny"]);
    const built = apply(page(), registry, [command], { audience: "builder" });
    expect(built.issues).toEqual([]);
    // A merchant keeps the builder's box but cannot change it by editing the document either.
    expect(checkDocument(built.data, registry, { ...merchant, previous: [built.data] })).toEqual([]);
    const edited = apply(built.data, registry, [{ op: "set", id: "h", props: { css: "color: blue" } }], { audience: "builder" }).data;
    expect(checkDocument(edited, registry, { ...merchant, previous: [built.data] }).map((i) => `${i.rule}:${i.path}`)).toEqual(["audience:css"]);
  });
});
