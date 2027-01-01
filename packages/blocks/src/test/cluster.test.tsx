import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { clusterLayout, instantiate, registry, type DocumentData } from "../index";
import { QuboRender } from "../render";
import { nextPlaces } from "../runtime";

const base = { spread: 67, depth: true, swapDepth: false, drop: { left: 0, right: 0 }, parallax: "none" as const };
const portrait = [2 / 3, 2 / 3, 2 / 3];
const bottom = (l: ReturnType<typeof clusterLayout>, i: number) => l.slots[i]!.y + (l.cardHeight * (1 + l.slots[i]!.s)) / 2;
const top = (l: ReturnType<typeof clusterLayout>, i: number) => l.slots[i]!.y + (l.cardHeight * (1 - l.slots[i]!.s)) / 2;

describe("cluster layout", () => {
  it("gives mixed pictures one height and the asked width on average", () => {
    const { widths, cardHeight } = clusterLayout([236 / 330, 224 / 330, 220 / 330], base);
    expect(widths.reduce((a, b) => a + b) / 3).toBeCloseTo(1);
    expect(widths[0]! / widths[2]!).toBeCloseTo(236 / 220);
    expect(widths[1]! / cardHeight).toBeCloseTo(224 / 330);
  });

  it("puts the middle card in front, or behind with swapDepth", () => {
    const front = clusterLayout(portrait, base).slots;
    expect(front[1]!.z).toBeGreaterThan(front[0]!.z);
    expect(front[1]!.s).toBeGreaterThan(front[2]!.s);
    const back = clusterLayout(portrait, { ...base, swapDepth: true }).slots;
    expect(back[1]!.z).toBeLessThan(back[0]!.z);
    expect([back[0]!.ry, back[1]!.ry, back[2]!.ry]).toEqual([12, 0, -12]);
  });

  it("never gives two cards the same depth, nor one in front of the page", () => {
    for (const n of [2, 3, 4]) {
      for (const depth of [true, false]) {
        const z = clusterLayout(Array(n).fill(1), { ...base, depth, spread: 20 }).slots.map((s) => s.z);
        expect(new Set(z).size).toBe(n);
        expect(Math.max(...z)).toBeLessThanOrEqual(0);
      }
    }
  });

  it("starts at the top edge and is as tall as its cards, whatever is dropped", () => {
    for (const patch of [{}, { drop: { left: 10, right: 30 } }, { parallax: "strong" as const, swapDepth: true }]) {
      const l = clusterLayout(portrait, { ...base, ...patch });
      expect(Math.min(...[0, 1, 2].map((i) => top(l, i)))).toBeCloseTo(0);
      expect(Math.max(...[0, 1, 2].map((i) => bottom(l, i)))).toBeCloseTo(l.height);
    }
    const l = clusterLayout(portrait, { ...base, drop: { left: 10, right: 30 } });
    expect((l.slots[2]!.y - l.slots[0]!.y) / l.cardHeight).toBeCloseTo(0.2);
  });

  it("fits every card inside the width it reports", () => {
    for (const ratios of [[1], [1.5, 0.6], [1.5, 0.6, 1], [1, 0.5, 1.8, 0.7]]) {
      const l = clusterLayout(ratios, { ...base, spread: 100 });
      l.slots.forEach((s, i) => expect(Math.abs(s.x) + (l.widths[i]! * s.s) / 2).toBeLessThanOrEqual(l.fit / 2 + 1e-9));
    }
  });

  it("lays four out two by two with the same gap both ways", () => {
    const l = clusterLayout([0.5, 0.5, 0.5, 0.5], { ...base, depth: false, spread: 88 });
    const [a, b, c] = l.slots;
    expect(b!.x - a!.x - 1).toBeCloseTo(c!.y - a!.y - l.cardHeight);
    expect(b!.y).toBe(a!.y);
    expect(c!.x).toBe(a!.x);
  });
});

describe("cluster rotation", () => {
  it("cycles every card through every place", () => {
    for (const n of [2, 3, 4]) {
      let places = Array.from({ length: n }, (_, i) => i);
      const seen = new Set<number>();
      for (let i = 0; i < n; i++) seen.add((places = nextPlaces(places, "cycle"))[0]!);
      expect(seen.size).toBe(n);
      expect(places).toEqual(Array.from({ length: n }, (_, i) => i));
    }
  });

  it("goes around the square with four, not across it", () => {
    expect(nextPlaces([0, 1, 2, 3], "cycle")).toEqual([1, 3, 0, 2]);
  });

  it("shuffle always swaps exactly two, the middle one included with three", () => {
    for (const n of [2, 3, 4]) {
      for (const r of [0, 0.3, 0.6, 0.99]) {
        const before = Array.from({ length: n }, (_, i) => i);
        const after = nextPlaces(before, "shuffle", () => r);
        expect([...after].sort()).toEqual(before);
        expect(after.filter((p, i) => p !== before[i])).toHaveLength(2);
        if (n === 3) expect(after[1]).not.toBe(1);
      }
    }
  });
});

describe("image cluster block", () => {
  const url = (c: string) => `/api/media/${"1".repeat(8)}-1111-4111-8111-${"1".repeat(12)}/${c.repeat(8)}-1111-4111-8111-${"1".repeat(12)}.jpg`;
  const assets = { a: { url: url("a"), width: 800, height: 1200 }, b: { url: url("b"), width: 1200, height: 800 } };
  const html = (props: Record<string, unknown>) => {
    const node = { type: "ImageCluster", props: { ...instantiate(registry, "ImageCluster").props, ...props, id: "c" } };
    const data: DocumentData = { root: { props: {} }, content: [node] };
    return renderToString(<QuboRender registry={registry} data={data} metadata={{ assets }} />);
  };
  const image = (assetId: string) => ({ image: { assetId, url: "", alt: assetId } });

  it("skips items without a picture and renders nothing when none has one", () => {
    expect(html({ images: [image("a"), { image: null }, image("b")] }).match(/<img/g)).toHaveLength(2);
    expect(html({ images: [{ image: null }] })).not.toContain("qb-cluster");
  });

  it("asks for each picture at the width it is drawn, per breakpoint", () => {
    const out = html({ images: [image("a")], aspect: "auto", size: { base: "sm", lg: "xl" } });
    expect(out).toContain('sizes="(min-width: 1024px) min(500px, 100vw), min(200px, 100vw)"');
    expect(out).toContain("--qb-cluster-w-lg:500px");
  });
});
