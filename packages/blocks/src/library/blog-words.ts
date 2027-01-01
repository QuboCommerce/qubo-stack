import type { RenderMetadata } from "../core";

/** Wording the blog blocks write themselves, in the language of the page. */
const words = {
  en: { minutes: (n: number) => `${n} min read`, noPosts: "No posts yet.", all: "All", categories: "Categories", featured: "Featured" },
  fr: { minutes: (n: number) => `${n} min de lecture`, noPosts: "Aucun article pour le moment.", all: "Tous", categories: "Catégories", featured: "À la une" },
  nl: { minutes: (n: number) => `${n} min leestijd`, noPosts: "Nog geen berichten.", all: "Alle", categories: "Categorieën", featured: "Uitgelicht" },
  de: { minutes: (n: number) => `${n} Min. Lesezeit`, noPosts: "Noch keine Beiträge.", all: "Alle", categories: "Kategorien", featured: "Empfohlen" },
};

export function blogWords(meta: RenderMetadata): (typeof words)["en"] {
  const lang = (meta.locale || meta.site?.locale || "en").slice(0, 2).toLowerCase();
  return words[lang as keyof typeof words] ?? words.en;
}
