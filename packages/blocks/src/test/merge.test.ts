import { describe, expect, it } from "vitest";
import { apply, createRegistry, defineBlock, defineSection, f, fillDefaults, instantiate, registry, type DocumentData } from "../index";

const box = defineBlock({
  name: "Box",
  label: "Box",
  description: "",
  category: "elements",
  fields: {
    corners: f.responsive(f.length("radius", { default: { step: "lg" } })),
    gap: f.responsive(f.length("gap", { empty: "Theme" })),
    height: f.responsive(f.group({ v: f.number({ default: 800 }), u: f.select(["px", "vh"]) })),
    cols: f.responsive(f.number({ default: 1 }), { default: { base: 1, md: 2 } }),
  },
  render: () => null,
});
const host = defineSection({ name: "Host", label: "Host", description: "", category: "sections", fields: { items: f.slot() }, render: () => null });
const own = createRegistry([host, box]);
const made = (props: Record<string, unknown>) => instantiate(own, "Box", { props }).props;

describe("a bare value means every width", () => {
  it("keeps the height of a booking section given without widths", () => {
    const props = instantiate(registry, "Booking", { props: { height: { v: 640, u: "vh" } } }).props;
    expect(props.height).toEqual({ base: { v: 640, u: "vh" } });
    expect(fillDefaults(registry.get("Booking")!.fields, { height: { v: 640, u: "vh" } }).height).toEqual({ base: { v: 640, u: "vh" } });
  });

  it("fills what a bare group leaves out and replaces the steps of a bare value", () => {
    expect(made({ height: { v: 400 } }).height).toEqual({ base: { v: 400, u: "px" } });
    expect(made({ cols: 3 }).cols).toEqual({ base: 3 });
    expect(made({ cols: { lg: 4 } }).cols).toEqual({ base: 1, md: 2, lg: 4 });
    expect(made({ cols: {} }).cols).toEqual({ base: 1, md: 2 });
  });

  it("replaces a length as a whole", () => {
    expect(made({ corners: { px: 24 } }).corners).toEqual({ base: { px: 24 } });
    expect(made({ corners: { md: { step: "sm" } } }).corners).toEqual({ base: { step: "lg" }, md: { step: "sm" } });
    expect(made({ corners: { base: { px: 10 } } }).corners).toEqual({ base: { px: 10 } });
  });
});

describe("commands on responsive fields", () => {
  const doc = (): DocumentData => {
    const res = apply({ root: { props: {} }, content: [] }, own, [
      { op: "add", parent: null, slot: null, type: "Host", id: "h" },
      { op: "add", parent: "h", slot: "items", type: "Box", id: "b", props: { height: { md: { v: 500, u: "px" } }, gap: { px: 8 } } },
    ]);
    expect(res.issues).toEqual([]);
    return res.data;
  };
  const set = (props: Record<string, unknown>, deny?: string[]) => apply(doc(), own, [{ op: "set", id: "b", props }], deny ? { deny } : {});
  const box = (data: DocumentData) => (data.content[0]!.props.items as { props: Record<string, unknown> }[])[0]!.props;

  it("writes every width or one, and can go back to the theme", () => {
    expect(box(set({ height: { v: 300 } }).data).height).toEqual({ base: { v: 300, u: "px" } });
    expect(box(set({ height: { md: { v: 300 } } }).data).height).toEqual({ base: { v: 800, u: "px" }, md: { v: 300, u: "px" } });
    expect(box(set({ gap: null }).data).gap).toEqual({ base: null });
  });

  it("refuses keys that are neither a width nor a part of the value", () => {
    expect(set({ height: { value: 300 } }).issues[0]?.message).toContain("value");
    expect(set({ height: { v: 300, md: { v: 200, u: "px" } } }).issues[0]?.message).toContain("Unknown width");
    expect(set({ corners: { px: 4, step: "lg" } }).issues.length).toBeGreaterThan(0);
    expect(set({ corners: null }).issues.length).toBeGreaterThan(0);
  });

  it("counts a bare value as a write to a denied width", () => {
    expect(set({ height: { v: 300 } }, ["height.md"]).issues[0]?.rule).toBe("deny");
    expect(set({ height: { base: { v: 300, u: "px" } } }, ["height.md"]).issues).toEqual([]);
  });
});
