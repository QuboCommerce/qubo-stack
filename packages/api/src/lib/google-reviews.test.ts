import { describe, expect, it } from "bun:test";
import { createPlaceReviews, parsePlace, type PlaceReviews, type PlaceReviewsDeps } from "./google-reviews";

const answer = (author: string): PlaceReviews => ({ rating: 4.8, count: 12, reviews: [{ author, text: "Top", rating: 5, publishedAt: null }] });

function setup(patch: Partial<PlaceReviewsDeps> = {}) {
  const clock = { t: 0 };
  const calls: string[] = [];
  const stored = new Map<string, PlaceReviews>();
  const source = { placeId: "place", key: "key" };
  const state = { down: false };
  const get = createPlaceReviews({
    source: async () => source,
    fetch: async (_, language) => {
      calls.push(language);
      if (state.down) throw new Error("down");
      return answer(`${language}-${calls.length}`);
    },
    lastGood: async (_, language) => stored.get(language) ?? null,
    save: async (_, __, language, value) => stored.set(language, value),
    now: () => clock.t,
    ...patch,
  });
  return { clock, calls, stored, source, state, get };
}

describe("Google reviews", () => {
  it("asks Google once per hour and language, also for requests that arrive together", async () => {
    const { clock, calls, get } = setup();
    await Promise.all([get("s", "nl"), get("s", "nl"), get("s", "fr")]);
    clock.t = 3_599_999;
    await get("s", "nl");
    expect(calls).toEqual(["nl", "fr"]);
    clock.t = 3_600_000;
    expect((await get("s", "nl"))?.reviews[0]?.author).toBe("nl-3");
  });

  it("falls back to the last good answer of that language, and tries again after five minutes", async () => {
    const { clock, calls, stored, state, get } = setup();
    state.down = true;
    stored.set("nl", answer("kept"));
    expect((await get("s", "nl"))?.reviews[0]?.author).toBe("kept");
    expect(await get("s", "fr")).toBeNull();
    clock.t = 299_999;
    await get("s", "nl");
    expect(calls).toEqual(["nl", "fr"]);
    state.down = false;
    clock.t = 300_000;
    expect((await get("s", "nl"))?.reviews[0]?.author).toBe("nl-3");
  });

  it("answers when keeping the result fails, and retries at once with a new key", async () => {
    const { calls, source, state, get } = setup({ save: () => Promise.reject(new Error("read only")) });
    state.down = true;
    expect(await get("s", "nl")).toBeNull();
    state.down = false;
    source.key = "fixed";
    expect((await get("s", "nl"))?.rating).toBe(4.8);
    expect(calls).toHaveLength(2);
  });

  it("reads a Places answer and drops reviews without words, name or rating", () => {
    const review = { rating: 5, publishTime: "2026-12-01T10:00:00Z", text: { text: " Top! " }, authorAttribution: { displayName: "An" } };
    expect(parsePlace({ rating: 4.9, userRatingCount: 87, reviews: [review, { ...review, text: undefined }, { ...review, authorAttribution: {} }, { ...review, rating: undefined }] })).toEqual({
      rating: 4.9,
      count: 87,
      reviews: [{ author: "An", text: "Top!", rating: 5, publishedAt: "2026-12-01T10:00:00Z" }],
    });
    expect(parsePlace({})).toEqual({ rating: null, count: 0, reviews: [] });
  });
});
