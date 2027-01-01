import { wordsFor, type RenderMetadata } from "../core";

/** Wording the document blocks (Tabs, Text, Callout, Gallery) write themselves, in the language of the page. */
const words = {
  en: { tabs: "Tabs", article: "Article", image: "Image", info: "Information", note: "Note", warning: "Warning" },
  fr: { tabs: "Onglets", article: "Article", image: "Image", info: "Information", note: "Remarque", warning: "Attention" },
  nl: { tabs: "Tabbladen", article: "Artikel", image: "Afbeelding", info: "Informatie", note: "Opmerking", warning: "Let op" },
  de: { tabs: "Tabs", article: "Artikel", image: "Bild", info: "Information", note: "Hinweis", warning: "Achtung" },
};

export const documentWords = (meta: RenderMetadata) => wordsFor<(typeof words)["en"]>(words, meta);
