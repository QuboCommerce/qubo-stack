import type { RenderMetadata } from "./context";

type Words<T> = { en: T } & Record<string, T>;

/** Language of a locale: `nl-BE` is `nl`. */
export const languageOf = (locale: string) => locale.slice(0, 2).toLowerCase();

/** Language of the page being rendered. */
export const pageLanguage = (meta: RenderMetadata) => languageOf(meta.locale || meta.site?.locale || "en");

/** Built-in wording in a language; English when there is none. */
export const wordsIn = <T,>(words: Words<T>, language: string): T => words[language] ?? words.en;

/** Built-in wording in the language of the page. */
export const wordsFor = <T,>(words: Words<T>, meta: RenderMetadata): T => wordsIn(words, pageLanguage(meta));
