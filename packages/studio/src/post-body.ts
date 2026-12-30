import sanitizeHtml from "sanitize-html";

const WORDS_PER_MINUTE = 200;

const HEADINGS = ["h2", "h3", "h4", "h5", "h6"];
const ALIGNED = Object.fromEntries(["p", ...HEADINGS].map((tag) => [tag, ["style"]]));

const options: sanitizeHtml.IOptions = {
  allowedTags: [
    ...HEADINGS,
    ...["p", "br", "hr", "blockquote", "pre", "ul", "ol", "li", "figure", "figcaption", "img"],
    ...["a", "strong", "b", "em", "i", "u", "s", "code", "sub", "sup"],
  ],
  allowedAttributes: { ...ALIGNED, a: ["href", "target", "rel", "title"], img: ["src", "alt", "title", "width", "height"], ol: ["start"] },
  allowedStyles: { "*": { "text-align": [/^(left|right|center|justify)$/] } },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: {
    img: ["http", "https"],
    // `page:about` and `product:slug` are internal links; whoever renders the body turns them into paths.
    a: ["http", "https", "mailto", "tel", "page", "product"],
  },
  transformTags: {
    // The post title is the page's only h1.
    h1: "h2",
    a: (tagName, attribs) => ({
      tagName,
      attribs: attribs.target === "_blank" ? { ...attribs, rel: "noopener noreferrer" } : attribs,
    }),
  },
  exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
};

/** Post body as it is stored: the rich text editor's markup and nothing else. Null when there is nothing to show. */
export function sanitizePostBody(html: string | null | undefined): string | null {
  const clean = sanitizeHtml(html ?? "", options).trim();
  return countWords(clean) || clean.includes("<img") ? clean : null;
}

/** Tags count as spaces, so "</p><p>" never glues two words together. Expects sanitised HTML. */
function countWords(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Whole minutes at 200 words a minute, at least 1. Null for an empty body. Expects sanitised HTML. */
export const readingMinutes = (html: string | null) => (html ? Math.max(1, Math.ceil(countWords(html) / WORDS_PER_MINUTE)) : null);
