import { describe, expect, it } from "vitest";
import {
  apply,
  checkDocument,
  createRegistry,
  defineBlock,
  defineSection,
  f,
  instantiate,
  outline,
  registry,
  validateDocument,
  walkNodes,
  type Command,
  type DocumentData,
  type SlotNode,
} from "../index";

const empty = (): DocumentData => ({ root: { props: { title: "Test" } }, content: [] });

/** One section holding a heading, a text and a button group with one button. */
function page(): DocumentData {
  const { data, issues } = apply(empty(), registry, [
    { op: "add", parent: null, slot: null, type: "Section", id: "sec", props: { content: [] } },
    { op: "add", parent: "sec", slot: "content", type: "Heading", id: "head", props: { text: "Hello" } },
    { op: "add", parent: "sec", slot: "content", type: "Text", id: "text", props: { body: "<p>Body</p>" } },
    { op: "add", parent: "sec", slot: "content", type: "ButtonGroup", id: "group", props: { buttons: [] } },
    { op: "add", parent: "group", slot: "buttons", type: "Button", id: "btn", props: { label: "Go" } },
  ]);
  expect(issues).toEqual([]);
  return data;
}

function find(data: DocumentData, id: string): SlotNode {
  let hit: SlotNode | undefined;
  walkNodes(data, registry, ({ node }) => void (node.props.id === id && (hit = node)));
  if (!hit) throw new Error(`no node ${id}`);
  return hit;
}
const props = (data: DocumentData, id: string) => find(data, id).props as Record<string, any>;
const childIds = (data: DocumentData, id: string, slot: string) => (props(data, id)[slot] as SlotNode[]).map((n) => n.props.id);
const allIds = (data: DocumentData) => {
  const ids: unknown[] = [];
  walkNodes(data, registry, ({ node }) => void ids.push(node.props.id));
  return ids;
};

function refused(data: DocumentData, commands: Command[], opts: Parameters<typeof apply>[3] = {}) {
  const snapshot = structuredClone(data);
  const res = apply(data, registry, commands, opts);
  expect(res.data).toBe(data);
  expect(data).toEqual(snapshot);
  expect(res.created).toEqual([]);
  expect(res.issues.length).toBeGreaterThan(0);
  return res.issues;
}

describe("apply: operations", () => {
  it("adds at an index, fills defaults and gives preset children ids", () => {
    const { data, issues, created } = apply(page(), registry, [
      { op: "add", parent: "sec", slot: "content", index: 0, type: "Eyebrow", props: { text: "New" } },
      { op: "add", parent: null, slot: null, type: "CtaBand" },
    ]);
    expect(issues).toEqual([]);
    expect(created).toHaveLength(2);
    expect(childIds(data, "sec", "content")).toEqual([created[0], "head", "text", "group"]);
    expect(data.content.map((n) => n.type)).toEqual(["Section", "CtaBand"]);
    expect(allIds(data).every((id) => typeof id === "string" && id)).toBe(true);
    expect(validateDocument(data, registry)).toEqual([]);
  });

  it("adds from a preset", () => {
    const def = registry.list({ kind: "section" }).find((d) => d.presets.length)!;
    const preset = def.presets[0]!.id;
    expect(apply(empty(), registry, [{ op: "add", parent: null, slot: null, type: def.name, preset }]).issues).toEqual([]);
    expect(refused(empty(), [{ op: "add", parent: null, slot: null, type: def.name, preset: "nope" }])[0]!.message).toContain("nope");
  });

  it("sets a deep-merged patch and leaves siblings alone", () => {
    const { data, issues } = apply(page(), registry, [
      { op: "set", id: "sec", props: { section: { background: { overlay: 40 } } } },
      { op: "set", id: "head", props: { level: "h1" } },
    ]);
    expect(issues).toEqual([]);
    expect(props(data, "sec").section.background).toMatchObject({ overlay: 40, fit: "cover" });
    expect(props(data, "head")).toMatchObject({ level: "h1", text: "Hello" });
    expect(childIds(data, "sec", "content")).toEqual(["head", "text", "group"]);
  });

  it("unsets to the block's own default, including chrome overrides and list items", () => {
    const start = apply(empty(), registry, [
      { op: "add", parent: null, slot: null, type: "Hero", id: "hero", props: { section: { spacingTop: "none", scheme: "deep" } } },
      { op: "add", parent: null, slot: null, type: "Faq", id: "faq", props: { items: [{ question: "Q", answer: "A" }] } },
    ]).data;
    const { data, issues } = apply(start, registry, [
      { op: "unset", id: "hero", paths: ["section.spacingTop"] },
      { op: "unset", id: "faq", paths: ["items.0.answer"] },
    ]);
    expect(issues).toEqual([]);
    expect(props(data, "hero").section).toMatchObject({ spacingTop: { base: "2xl" }, scheme: "deep" });
    expect(props(data, "faq").items[0].question).toBe("Q");
    expect(props(data, "faq").items[0].answer).not.toBe("A");
    for (const path of ["nope", "items.4.answer", "items.0"]) refused(start, [{ op: "unset", id: "faq", paths: [path] }]);
  });

  it("moves within and across parents, keeping the subtree's ids", () => {
    const { data, issues } = apply(page(), registry, [
      { op: "move", id: "group", parent: "sec", slot: "content", index: 0 },
      { op: "add", parent: null, slot: null, type: "Section", id: "sec2", props: { content: [] } },
      { op: "move", id: "text", parent: "sec2", slot: "content", index: 0 },
      { op: "move", id: "sec2", parent: null, slot: null, index: 0 },
    ]);
    expect(issues).toEqual([]);
    expect(data.content.map((n) => n.props.id)).toEqual(["sec2", "sec"]);
    expect(childIds(data, "sec", "content")).toEqual(["group", "head"]);
    expect(childIds(data, "sec2", "content")).toEqual(["text"]);
    expect(childIds(data, "group", "buttons")).toEqual(["btn"]);
  });

  it("removes a node with its children", () => {
    const { data } = apply(page(), registry, [{ op: "remove", id: "group" }]);
    expect(allIds(data)).toEqual(["sec", "head", "text"]);
  });

  it("duplicates next to the original with fresh ids all the way down", () => {
    const { data, created, issues } = apply(page(), registry, [{ op: "duplicate", id: "sec" }]);
    expect(issues).toEqual([]);
    expect(data.content.map((n) => n.props.id)).toEqual(["sec", created[0]]);
    const ids = allIds(data);
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
    expect(ids.slice(0, 5)).toEqual(allIds(page()));
  });

  it("merges page settings into the root", () => {
    const { data } = apply(page(), registry, [{ op: "root", props: { transition: "none" } }]);
    expect(data.root.props).toEqual({ title: "Test", transition: "none" });
    refused(page(), [{ op: "root", props: { title: 4 } }]);
    refused(page(), [{ op: "root", props: { colour: "red" } }]);
  });
});

describe("apply: refusals", () => {
  const cases: [string, Command, string][] = [
    ["an unknown block type", { op: "add", parent: null, slot: null, type: "Nope" }, "structure"],
    ["a child the slot does not allow", { op: "add", parent: "group", slot: "buttons", type: "Heading" }, "slot"],
    ["moving into a slot that does not allow it", { op: "move", id: "head", parent: "group", slot: "buttons", index: 0 }, "slot"],
    ["a section inside a slot", { op: "add", parent: "sec", slot: "content", type: "Faq" }, "nested-section"],
    ["an element at the top level", { op: "add", parent: null, slot: null, type: "Heading" }, "top-level"],
    ["a value outside a fixed list", { op: "set", id: "head", props: { level: "h9" } }, "choice"],
    ["a bad value in a nested child", { op: "add", parent: "sec", slot: "content", type: "ButtonGroup", props: { buttons: [{ type: "Button", props: { emphasis: "loud" } }] } }, "choice"],
    ["a list below its minimum", { op: "add", parent: null, slot: null, type: "AnnouncementBar", props: { messages: [] } }, "list"],
    ["a list above its maximum", { op: "add", parent: null, slot: null, type: "SiteFooter", props: { columns: [{}, {}, {}, {}, {}] } }, "list"],
    ["an unknown field", { op: "set", id: "head", props: { txet: "x" } }, "command"],
    ["changing a node's id", { op: "set", id: "head", props: { id: "other" } }, "command"],
    ["children passed through set", { op: "set", id: "sec", props: { content: [] } }, "command"],
    ["a missing node", { op: "remove", id: "ghost" }, "command"],
    ["a missing parent", { op: "add", parent: "ghost", slot: "content", type: "Text" }, "command"],
    ["a slot the parent does not have", { op: "add", parent: "sec", slot: "left", type: "Text" }, "command"],
    ["an index past the end", { op: "add", parent: "sec", slot: "content", index: 9, type: "Text" }, "command"],
    ["moving a node into itself", { op: "move", id: "sec", parent: "group", slot: "buttons", index: 0 }, "command"],
    ["an id that is taken", { op: "add", parent: "sec", slot: "content", type: "Text", id: "head" }, "structure"],
    ["an id translations cannot address", { op: "add", parent: "sec", slot: "content", type: "Text", id: "a.b" }, "command"],
    ["a malformed child", { op: "add", parent: null, slot: null, type: "Section", props: { content: ["text"] } }, "command"],
  ];
  it.each(cases)("refuses %s", (_name, command, rule) => {
    expect(refused(page(), [command]).map((i) => i.rule)).toContain(rule as never);
  });

  it("is atomic: one bad command undoes the good ones before it", () => {
    const issues = refused(page(), [
      { op: "set", id: "head", props: { text: "Changed" } },
      { op: "remove", id: "text" },
      { op: "set", id: "ghost", props: { text: "x" } },
    ]);
    expect(issues[0]!.command).toBe(2);
  });

  it("refuses blocks whose capability the site lacks", () => {
    const add: Command = { op: "add", parent: null, slot: null, type: "ProductGrid" };
    expect(refused(page(), [add], { capabilities: ["leads"] })[0]!.rule).toBe("capability");
    expect(apply(page(), registry, [add], { capabilities: ["commerce"] }).issues).toEqual([]);
  });

  it("still edits a document that already had a problem elsewhere", () => {
    const data = page();
    (data.content[0]!.props.section as Record<string, unknown>).anchorId = "Not Valid";
    const res = apply(data, registry, [{ op: "set", id: "head", props: { text: "Fine" } }]);
    expect(res.issues).toEqual([]);
    expect(props(res.data, "head").text).toBe("Fine");
  });
});

describe("apply: denied paths", () => {
  const deny = ["section.art", "level", "icon"];
  it("blocks the path, anything under it and anything that would reset it", () => {
    for (const command of [
      { op: "set", id: "head", props: { level: "h1" } },
      { op: "set", id: "sec", props: { section: { art: { size: 40 } } } },
      { op: "unset", id: "sec", paths: ["section"] },
      { op: "unset", id: "sec", paths: ["section.art.size"] },
      { op: "add", parent: null, slot: null, type: "Section", props: { content: [{ type: "Heading", props: { level: "h1" } }] } },
      { op: "add", parent: null, slot: null, type: "FeatureGrid", props: { items: [{ icon: "clock" }] } },
    ] as Command[]) {
      expect(refused(page(), [command], { deny: [...deny, "items.icon"] })[0]!.rule).toBe("deny");
    }
  });

  it("leaves other paths open", () => {
    expect(apply(page(), registry, [{ op: "set", id: "sec", props: { section: { scheme: "deep" } } }], { deny }).issues).toEqual([]);
  });
});

describe("audience", () => {
  const merchant = { audience: "merchant" as const };
  const withArt = () => apply(page(), registry, [{ op: "set", id: "sec", props: { section: { locked: true, art: { size: 45 } } } }], { audience: "builder" }).data;

  it("keeps builder fields away from a merchant's commands", () => {
    for (const command of [
      { op: "set", id: "sec", props: { section: { art: { size: 40 } } } },
      { op: "unset", id: "sec", paths: ["section.locked"] },
      { op: "unset", id: "sec", paths: ["section"] },
      { op: "add", parent: null, slot: null, type: "Section", props: { section: { locked: true } } },
    ] as Command[]) {
      expect(refused(withArt(), [command], merchant).map((i) => i.rule)).toContain("audience");
    }
  });

  it("lets a merchant edit around builder values, but not move or drop a locked section", () => {
    expect(apply(withArt(), registry, [{ op: "set", id: "sec", props: { section: { scheme: "deep" } } }], merchant).issues).toEqual([]);
    for (const command of [{ op: "remove", id: "sec" }, { op: "duplicate", id: "sec" }, { op: "move", id: "sec", parent: null, slot: null, index: 0 }] as Command[]) {
      expect(refused(withArt(), [command], merchant)[0]!.rule).toBe("audience");
      expect(apply(withArt(), registry, [command], { audience: "builder" }).issues).toEqual([]);
    }
  });

  it("checks a whole document against the stored one", () => {
    const stored = withArt();
    const edited = structuredClone(stored);
    (edited.content[0]!.props.section as any).scheme = "deep";
    const check = (data: DocumentData) => checkDocument(data, registry, { ...merchant, previous: [stored] }).map((i) => `${i.rule}:${i.path}`);
    expect(check(edited)).toEqual([]);

    (edited.content[0]!.props.section as any).art.size = 60;
    (edited.content[0]!.props.section as any).locked = false;
    expect(check(edited)).toEqual(["audience:section.art", "audience:section.locked"]);
    expect(checkDocument(edited, registry, { audience: "builder", previous: [stored] })).toEqual([]);

    const copy = structuredClone(stored);
    copy.content.push({ ...structuredClone(copy.content[0]!), props: { ...structuredClone(copy.content[0]!.props), id: "copy", content: [] } });
    expect(check(copy)).toEqual([]);
    expect(checkDocument(stored, registry, merchant).map((i) => i.rule)).toEqual(["audience", "audience"]);
  });
});

describe("checkDocument", () => {
  it("reports only what is new compared with the stored document", () => {
    const bad = (id: string): SlotNode => ({ type: "ButtonGroup", props: { ...instantiate(registry, "ButtonGroup").props, id, buttons: [{ type: "Text", props: { ...instantiate(registry, "Text").props, id: `${id}-t` } }] } });
    const stored = page();
    (stored.content[0]!.props.content as SlotNode[]).push(bad("old"));
    expect(checkDocument(stored, registry).map((i) => [i.rule, i.nodeId])).toEqual([["slot", "old-t"]]);
    const next = structuredClone(stored);
    (next.content[0]!.props.content as SlotNode[]).push(bad("new"));
    expect(checkDocument(next, registry, { previous: [stored] }).map((i) => i.nodeId)).toEqual(["new-t"]);
  });

  it("honours disallow and names the block and field in its message", () => {
    const small = createRegistry([
      defineSection({ name: "Box", label: "Box", description: "Box", category: "sections", fields: { body: f.slot({ disallow: ["Video"] }) }, render: () => null }),
      defineBlock({ name: "Video", label: "Video", description: "Video", category: "elements", fields: { size: f.select(["s", "m"], { label: "Size" }) }, render: () => null }),
    ]);
    const res = apply(empty(), small, [
      { op: "add", parent: null, slot: null, type: "Box", id: "box" },
      { op: "add", parent: "box", slot: "body", type: "Video", props: { size: "xl" } },
    ]);
    expect(res.issues.map((i) => i.rule).sort()).toEqual(["choice", "slot"]);
    expect(res.issues.find((i) => i.rule === "slot")!.message).toMatch(/Video.*Box/);
    expect(res.issues.find((i) => i.rule === "choice")!.message).toMatch(/Video.*size/);
  });
});

describe("outline", () => {
  it("lists ids, labels, a text summary and children by slot", () => {
    expect(outline(page(), registry)).toEqual([
      {
        id: "sec",
        type: "Section",
        label: registry.get("Section")!.label,
        summary: "",
        children: {
          content: [
            { id: "head", type: "Heading", label: "Heading", summary: "Hello", children: {} },
            { id: "text", type: "Text", label: registry.get("Text")!.label, summary: "Body", children: {} },
            {
              id: "group",
              type: "ButtonGroup",
              label: registry.get("ButtonGroup")!.label,
              summary: "",
              children: { buttons: [{ id: "btn", type: "Button", label: "Button", summary: "Go", children: {} }] },
            },
          ],
        },
      },
    ]);
  });
});

describe("apply: slots inside list items", () => {
  const head = (text: string, id?: string) => ({ type: "Heading", props: { text, ...(id ? { id } : {}) } });
  const tabs = () => {
    const res = apply(page(), registry, [
      { op: "add", parent: "sec", slot: "content", type: "Tabs", id: "tabs", props: { tabs: [{ label: "One", content: [head("A", "a")] }, { label: "Two", content: [head("B", "b")] }] } },
    ]);
    expect(res.issues).toEqual([]);
    return res.data;
  };

  it("keeps the blocks of each tab", () => {
    const data = tabs();
    expect([props(data, "tabs").tabs.length, props(data, "a").text, props(data, "b").text]).toEqual([2, "A", "B"]);
  });

  it("refuses a child that carries its blocks outside its props", () => {
    const child = { type: "Stack", id: "x", props: {}, children: { items: [head("Lost")] } };
    const issues = refused(page(), [{ op: "add", parent: "sec", slot: "content", type: "Tabs", props: { tabs: [{ label: "One", content: [child] }] } }]);
    expect(issues.map((i) => i.path)).toEqual(["tabs.0.content.0.id", "tabs.0.content.0.children"]);
  });

  it("keeps the blocks when the list is set without them, and completes those of a new item", () => {
    const { data, issues } = apply(tabs(), registry, [{ op: "set", id: "tabs", props: { tabs: [{ label: "Uno" }, { label: "Dos" }, { label: "Tres" }] } }]);
    expect(issues).toEqual([]);
    const list = props(data, "tabs").tabs;
    expect(list.map((t: { label: string }) => t.label)).toEqual(["Uno", "Dos", "Tres"]);
    expect([list[0].content[0].props.id, list[1].content[0].props.id]).toEqual(["a", "b"]);
    expect(list[2].content[0].props.id).toBeTruthy();
    expect(list[2].content[0].props._v).toBe(registry.get("Text")!.version);
  });

  it("does not drop an item that still holds blocks", () => {
    const data = apply(tabs(), registry, [
      { op: "set", id: "tabs", props: { tabs: [{ label: "One" }, { label: "Two" }, { label: "Three" }] } },
      { op: "add", parent: "tabs", slot: "tabs.2.content", type: "Heading", id: "c" },
    ]).data;
    const shorter: Command = { op: "set", id: "tabs", props: { tabs: [{ label: "One" }, { label: "Two" }] } };
    expect(refused(data, [shorter])[0]!.message).toContain('"tabs.2" holds blocks');
    expect(refused(data, [{ op: "unset", id: "tabs", paths: ["tabs"] }])[0]!.message).toContain("would drop");
    const [filler] = props(data, "tabs").tabs[2].content;
    const res = apply(data, registry, [{ op: "remove", id: "c" }, { op: "remove", id: filler.props.id }, shorter]);
    expect(res.issues).toEqual([]);
    expect(props(res.data, "tabs").tabs).toHaveLength(2);
  });
});
