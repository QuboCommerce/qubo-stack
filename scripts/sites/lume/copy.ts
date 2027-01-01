import { hashText } from "@qubo/blocks";
import type { Breakpoint } from "@qubo/stylekit";
import { readPage } from "./content";

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const paragraph = (s: string) => `<p>${escapeHtml(s)}</p>`;

/** The captured texts, links and images of a live page, by section. */
export async function pageCopy(slug: string) {
  const { sections } = await readPage(slug);
  return (name: string) => {
    const found = sections.filter((s) => s.name === name);
    if (!found.length) throw new Error(`${slug} has no section "${name}"`);
    const pick = <T>(list: T[], what: string, i: number): T => {
      const item = list[i];
      if (item === undefined) throw new Error(`${slug}, ${name}: no ${what} ${i + 1}`);
      return item;
    };
    const texts = found.flatMap((s) => s.texts ?? []);
    const links = found.flatMap((s) => s.links ?? []);
    const images = found.flatMap((s) => s.images ?? []);
    return {
      /** Every text with this tag, in page order. */
      all: (tag: string) => texts.filter((t) => t.tag === tag).map((t) => t.text),
      text: (tag: string, i = 0) => pick(texts.filter((t) => t.tag === tag), `<${tag}>`, i).text,
      /** A link by where it goes, or a button (no `href`) by its place. */
      link: (start: string) => pick(links.filter((l) => l.href?.startsWith(start)), `link to ${start}`, 0),
      button: (i = 0) => pick(links.filter((l) => !l.href), "button", i).label,
      image: (i = 0) => pick(images, "image", i).src,
    };
  };
}

/** Forced line breaks by word: `{ base: [2, 3] }` breaks after the second and the third word, from that breakpoint up. */
export function breaks(text: string, after: Partial<Record<Breakpoint, number[]>>) {
  const ends = [...text.matchAll(/\S+/g)].map((m) => m.index + m[0].length);
  const at = Object.fromEntries(
    Object.entries(after).map(([bp, words]) => [
      bp,
      words.map((n) => {
        if (!ends[n - 1] || n >= ends.length) throw new Error(`No break after word ${n}: the text has ${ends.length} words`);
        return ends[n - 1]!;
      }),
    ]),
  );
  return { ranges: [{ hash: hashText(text), at }] };
}
