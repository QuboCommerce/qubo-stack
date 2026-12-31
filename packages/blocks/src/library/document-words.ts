import type { RenderMetadata } from "../core";

/** Wording the Tabs and Text blocks write themselves, in the language of the page. */
const words = {
  en: { tabs: "Tabs", article: "Article" },
  fr: { tabs: "Onglets", article: "Article" },
  nl: { tabs: "Tabbladen", article: "Artikel" },
  de: { tabs: "Tabs", article: "Artikel" },
};

export function documentWords(meta: RenderMetadata): (typeof words)["en"] {
  const lang = (meta.locale || meta.site?.locale || "en").slice(0, 2).toLowerCase();
  return words[lang as keyof typeof words] ?? words.en;
}
