import type { ReviewsData } from "@qubo/blocks";
import { ratingLd } from "./seo";
import type { Storefront } from "./site";

const units = [
  ["year", 365],
  ["month", 30],
  ["week", 7],
  ["day", 1],
] as const;

/** "2 months ago" in the language of the page; empty without a valid date. */
export function timeAgo(iso: string | null, locale: string, now = Date.now()): string {
  const days = iso ? Math.floor((now - Date.parse(iso)) / 86_400_000) : NaN;
  if (!Number.isFinite(days)) return "";
  const [unit, size] = units.find(([, size]) => days >= size) ?? units[3];
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-Math.floor(Math.max(days, 0) / size), unit);
}

/** What a Reviews section needs besides its own list. Google being away leaves its part empty. */
export async function reviewsData(sf: Storefront, { google, rating }: { google: boolean; rating: boolean }): Promise<ReviewsData> {
  const seed = Math.floor(Math.random() * 2 ** 32);
  const place = google
    ? await sf.client.getGoogleReviews().catch((error) => {
        console.warn("[storefront] Google reviews failed", error);
        return null;
      })
    : null;
  return {
    seed,
    google: (place?.reviews ?? []).map((r) => ({ quote: r.text, author: r.author, rating: r.rating, date: timeAgo(r.publishedAt, sf.locale) })),
    structuredData: (rating && ratingLd(sf, place)) || undefined,
  };
}
