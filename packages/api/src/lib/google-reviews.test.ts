import { describe, expect, it } from "bun:test";
import { createPlaceReviews, parsePlace, type PlaceReviews } from "./google-reviews";

const answer = (author: string): PlaceReviews => ({ rating: 4.8, count: 12, reviews: [{ author, text: "Top", rating: 5, publishedAt: null }] });

function setup() {
  const clock = { t: 0 };
  const calls: string[] = [];
  const source = { placeId: "place", key: "key" };
  const state = { down: false };
  const get = createPlaceReviews({
    source: async () => source,
    fetch: async (_, language) => {
      calls.push(language);
      if (state.down) throw new Error("down");
      return answer(`${language}-${calls.length}`);
    },
    now: () => clock.t,
  });
  return { clock, calls, source, state, get };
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

  it("keeps the last good answer of that language through repeated failures, trying every five minutes", async () => {
    const { clock, calls, state, get } = setup();
    await get("s", "nl");
    state.down = true;
    clock.t = 3_600_000;
    expect((await get("s", "nl"))?.reviews[0]?.author).toBe("nl-1");
    expect(await get("s", "fr")).toBeNull();
    clock.t += 299_999;
    await get("s", "nl");
    expect(calls).toEqual(["nl", "nl", "fr"]);
    clock.t += 1;
    expect((await get("s", "nl"))?.reviews[0]?.author).toBe("nl-1");
    state.down = false;
    clock.t += 300_000;
    expect((await get("s", "nl"))?.reviews[0]?.author).toBe("nl-5");
  });

  it("retries at once with a new key", async () => {
    const { calls, source, state, get } = setup();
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
