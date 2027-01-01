import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { instantiate, mergeReviews, type Review, type ReviewsData } from "..";
import { registry } from "../library";
import { QuboRender } from "../render";
import { nearestPlace, restingPlaces, stepTarget } from "../runtime";

const own = (author: string, patch: Partial<Review> = {}): Review => ({ author, quote: `${author} says`, rating: 5, date: "", source: "manual", sourceLabel: "", ...patch });
const live = (author: string, rating = 5) => ({ author, quote: `${author} on Google`, rating, date: "" });
const all = { minRating: 1, max: 12, shuffle: false, seed: 0 };
const names = (list: Review[]) => list.map((r) => r.author);

describe("mergeReviews", () => {
  it("puts Google after the kept list and shows a copied Google review once", () => {
    const merged = mergeReviews([own("An"), own("Bo", { source: "google" }), own("Cy", { source: "salonized" })], [live(" bo "), live("Cy")], all);
    expect(merged.map((r) => [r.author.trim(), r.source])).toEqual([["An", "manual"], ["Cy", "salonized"], ["bo", "google"], ["Cy", "google"]]);
  });

  it("drops low ratings before counting to the maximum", () => {
    expect(names(mergeReviews([own("An", { rating: 2 }), own("Bo")], [live("Cy", 3), live("Di"), live("Ed")], { ...all, minRating: 4, max: 2 }))).toEqual(["Bo", "Di"]);
  });

  it("shuffles the same way for the same seed, over the whole list", () => {
    const list = Array.from({ length: 12 }, (_, i) => own(String(i)));
    const once = names(mergeReviews(list, [], { ...all, shuffle: true, seed: 7 }));
    expect(names(mergeReviews(list, [], { ...all, shuffle: true, seed: 7 }))).toEqual(once);
    expect(names(mergeReviews(list, [], { ...all, shuffle: true, seed: 8 }))).not.toEqual(once);
    expect([...once].sort()).toEqual(names(list).sort());
    const firsts = new Set(Array.from({ length: 60 }, (_, seed) => mergeReviews(list, [], { ...all, max: 3, shuffle: true, seed })[0]!.author));
    expect(firsts.size).toBeGreaterThan(8);
  });
});

describe("Reviews section", () => {
  const render = (props: Record<string, unknown>, data?: ReviewsData) => {
    const node = instantiate(registry, "Reviews", { props });
    return renderToStaticMarkup(<QuboRender registry={registry} data={{ root: { props: {} }, content: [node] }} metadata={{ locale: "nl-BE", data: { [String(node.props.id)]: data } }} />);
  };
  const items = [{ quote: "Prima", author: "An", rating: 4 }];

  it("shows the kept list when Google is on but gave nothing", () => {
    const html = render({ sources: { manual: true, google: true }, items }, { seed: 1, google: [] });
    expect(html).toContain("Prima");
    expect(html).toContain('aria-label="4 van 5"');
    expect(html).not.toContain("ld+json");
  });

  it("shows Google reviews only when the source is on, and the rating only when asked for, escaped", () => {
    const data = { seed: 1, google: [live("Bo")], structuredData: { name: "</script>" } };
    expect(render({ sources: { manual: false, google: true }, items }, data)).not.toContain("ld+json");
    const html = render({ sources: { manual: false, google: true }, items, structuredData: true }, data);
    expect(html).toContain("Bo on Google");
    expect(html).not.toContain("Prima");
    expect(html).toContain('{"name":"\\u003c/script>"}');
    expect(render({ sources: { manual: true, google: false }, items }, { seed: 1, google: [live("Bo")] })).not.toContain("Bo on Google");
  });

  it("names each place the shown reviews come from once, and only on request", () => {
    const list = [own("An", { source: "salonized" }), own("Bo"), own("Cy", { source: "salonized" }), own("Di", { source: "other", sourceLabel: "Treatwell" })];
    const row = (props: Record<string, unknown>) => /<ul class="qb-review-sources".*?<\/ul>/.exec(render({ items: list, ...props }, { seed: 1, google: [live("Ed")] }))?.[0].replace(/<svg.*?<\/svg>|<span.*?<\/span>/g, "").match(/>([^<]+)</g);
    expect(row({ showSources: true, sources: { manual: true, google: true } })).toEqual([">Salonized<", ">Treatwell<", ">Google<"]);
    expect(row({ showSources: true, sources: { manual: true, google: false }, max: 3 })).toEqual([">Salonized<"]);
    expect(row({})).toBeUndefined();
  });

  it("leaves nothing behind on the site without reviews", () => {
    expect(render({ sources: { manual: false, google: true }, items }, { seed: 1, google: [] })).not.toContain("qb-reviews");
  });
});

describe("carousel steps", () => {
  const starts = [0, 100, 200, 300, 400];
  it("moves card by card and goes round, also where the last cards rest together", () => {
    expect(stepTarget(starts, 250, 0, 1)).toBe(100);
    expect(stepTarget(starts, 250, 200, 1)).toBe(250);
    expect(stepTarget(starts, 250, 250, 1)).toBe(0);
    expect(stepTarget(starts, 250, 0, -1)).toBe(250);
    expect(stepTarget(starts, 250, 250, -1)).toBe(200);
    expect(stepTarget(starts, 250, 100.6, -1)).toBe(0);
  });

  it("has one dot per resting position and marks the nearest", () => {
    const places = restingPlaces(starts, 250);
    expect(places).toEqual([0, 100, 200, 250]);
    expect([0, 40, 60, 240, 250].map((at) => nearestPlace(places, at))).toEqual([0, 0, 1, 3, 3]);
  });
});
