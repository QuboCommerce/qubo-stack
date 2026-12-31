import { INTEGRATIONS } from "@qubo/shared/integrations";

/** What Google says about one place, in one language. */
export type PlaceReviews = {
  /** Average over every review on Google, not only the few listed here. */
  rating: number | null;
  count: number;
  reviews: { author: string; text: string; rating: number; publishedAt: string | null }[];
};

const HOUR = 60 * 60 * 1000;
/** After a failure Google is left alone this long. */
const RETRY = 5 * 60 * 1000;
const TIMEOUT = 4000;

type Body = {
  rating?: unknown;
  userRatingCount?: unknown;
  reviews?: { rating?: unknown; publishTime?: unknown; text?: { text?: unknown }; authorAttribution?: { displayName?: unknown } }[];
};

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Reviews without words or a name are left out: there is nothing to quote. */
export function parsePlace(body: Body): PlaceReviews {
  return {
    rating: typeof body.rating === "number" ? body.rating : null,
    count: typeof body.userRatingCount === "number" ? body.userRatingCount : 0,
    reviews: (Array.isArray(body.reviews) ? body.reviews : []).flatMap((r) => {
      const review = { author: text(r.authorAttribution?.displayName), text: text(r.text?.text), rating: Number(r.rating), publishedAt: text(r.publishTime) || null };
      return review.author && review.text && review.rating >= 1 && review.rating <= 5 ? [review] : [];
    }),
  };
}

/** Place Details of the Places API (New). `QUBO_GOOGLE_PLACES_URL` points it at a stand-in for tests. */
export async function fetchPlace(source: { placeId: string; key: string }, language: string): Promise<PlaceReviews> {
  const base = (process.env.QUBO_GOOGLE_PLACES_URL || `https://${INTEGRATIONS.google_places.hosts[0]}`).replace(/\/$/, "");
  const res = await fetch(`${base}/v1/places/${encodeURIComponent(source.placeId)}?languageCode=${encodeURIComponent(language)}`, {
    headers: { "x-goog-api-key": source.key, "x-goog-fieldmask": "rating,userRatingCount,reviews" },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`Places API answered ${res.status}`);
  return parsePlace((await res.json()) as Body);
}

export type PlaceReviewsDeps = {
  /** Null when the site has no Google source. */
  source: (siteId: string) => Promise<{ placeId: string; key: string } | null>;
  fetch: typeof fetchPlace;
  lastGood: (siteId: string, language: string) => Promise<PlaceReviews | null>;
  save: (siteId: string, placeId: string, language: string, value: PlaceReviews) => Promise<unknown>;
  now?: () => number;
};

/**
 * One call to Google per hour, place and language, shared by requests that
 * arrive together. When Google fails, the last good answer is used.
 */
export function createPlaceReviews({ source, fetch, lastGood, save, now = Date.now }: PlaceReviewsDeps) {
  const memory = new Map<string, { key: string; until: number; value: Promise<PlaceReviews | null> }>();
  return async (siteId: string, language: string): Promise<PlaceReviews | null> => {
    const from = await source(siteId);
    if (!from) return null;
    const id = `${siteId}:${from.placeId}:${language}`;
    const hit = memory.get(id);
    if (hit && hit.key === from.key && hit.until > now()) return hit.value;

    const load = async () => {
      try {
        const value = await fetch(from, language);
        await save(siteId, from.placeId, language, value).catch((error) => console.warn(`[reviews] could not keep the answer for site ${siteId}`, error));
        return value;
      } catch (error) {
        console.warn(`[reviews] Google Places failed for site ${siteId}: ${error instanceof Error ? error.message : error}`);
        entry.until = now() + RETRY;
        return lastGood(siteId, language).catch(() => null);
      }
    };
    const entry = { key: from.key, until: now() + HOUR, value: Promise.resolve<PlaceReviews | null>(null) };
    entry.value = load();
    memory.set(id, entry);
    return entry.value;
  };
}
