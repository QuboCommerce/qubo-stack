import { textOf, type RenderMetadata } from "../core";

export type Review = { quote: string; author: string; rating: number; date: string; source: "manual" | "google" | "salonized" | "other"; sourceLabel: string };

/** `metadata.data[nodeId]` of a Reviews section. */
export type ReviewsData = {
  /** Reviews Google answered with; empty when it is off or down. */
  google: Omit<Review, "source" | "sourceLabel">[];
  /** Order of a shuffled list. */
  seed: number;
  /** AggregateRating JSON-LD, only when the section asks for it and Google returned a rating. */
  structuredData?: object;
};

/** Fisher-Yates with a small seeded generator: the same seed gives the same order. */
export function shuffled<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const nameOf = (r: Review) => textOf(r.author).trim().toLowerCase();

/**
 * Hand-kept reviews first, then the ones from Google. A Google review that was
 * also copied by hand shows once, as Google has it now.
 */
export function mergeReviews(manual: Review[], google: ReviewsData["google"], o: { minRating: number; max: number; shuffle: boolean; seed: number }): Review[] {
  const live = google.map((r): Review => ({ ...r, source: "google", sourceLabel: "" }));
  const names = new Set(live.map(nameOf));
  const all = [...manual.filter((r) => r.source !== "google" || !names.has(nameOf(r))), ...live].filter((r) => r.rating >= o.minRating);
  return (o.shuffle ? shuffled(all, o.seed) : all).slice(0, o.max);
}

/** Wording the Reviews section writes itself, in the language of the page. */
const words = {
  en: { list: "Reviews", previous: "Previous reviews", next: "Next reviews", stars: (n: number) => `${n} out of 5`, go: (n: number) => `Go to review ${n}`, sources: "Reviews written on" },
  fr: { list: "Avis", previous: "Avis précédents", next: "Avis suivants", stars: (n: number) => `${n} sur 5`, go: (n: number) => `Aller à l'avis ${n}`, sources: "Avis publiés sur" },
  nl: { list: "Beoordelingen", previous: "Vorige beoordelingen", next: "Volgende beoordelingen", stars: (n: number) => `${n} van 5`, go: (n: number) => `Ga naar beoordeling ${n}`, sources: "Beoordelingen geschreven op" },
  de: { list: "Bewertungen", previous: "Vorherige Bewertungen", next: "Nächste Bewertungen", stars: (n: number) => `${n} von 5`, go: (n: number) => `Zu Bewertung ${n}`, sources: "Bewertungen geschrieben auf" },
};

export function reviewWords(meta: RenderMetadata): (typeof words)["en"] {
  const lang = (meta.locale || meta.site?.locale || "en").slice(0, 2).toLowerCase();
  return words[lang as keyof typeof words] ?? words.en;
}
