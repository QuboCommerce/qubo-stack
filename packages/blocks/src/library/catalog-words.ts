import { wordsFor, type RenderMetadata } from "../core";

/**
 * Built-in wording for catalog chrome (search, pagination). Fields that hold
 * this text default to "", which means "use the site's language", so published
 * documents pick it up without an edit.
 */
const words = {
  en: {
    search: "Search",
    searchPlaceholder: "Product or reference",
    previous: "Previous",
    next: "Next",
    pages: "Pages",
    page: "Page",
    range: (from: number, to: number, total: number) => `${from} to ${to} of ${total}`,
  },
  fr: {
    search: "Rechercher",
    searchPlaceholder: "Produit ou référence",
    previous: "Précédent",
    next: "Suivant",
    pages: "Pages",
    page: "Page",
    range: (from: number, to: number, total: number) => `${from} à ${to} sur ${total}`,
  },
  nl: {
    search: "Zoeken",
    searchPlaceholder: "Product of referentie",
    previous: "Vorige",
    next: "Volgende",
    pages: "Pagina's",
    page: "Pagina",
    range: (from: number, to: number, total: number) => `${from} tot ${to} van ${total}`,
  },
};

export type CatalogWords = (typeof words)["en"];

export const catalogWords = (meta: RenderMetadata) => wordsFor<(typeof words)["en"]>(words, meta);
