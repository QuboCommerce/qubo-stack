import { block, type Block } from "../../lib/build";
import { readJson, readText } from "../content";
import { copyText, lead, title } from "./treatment-parts";

export type LegalDocument = { id: string; label: string; shortLabel: string; title: string; subtitle: string; lastUpdated: string | null; file: string };
export const legalDocuments = () => readJson<LegalDocument[]>("legal/index.json");

const box = (html: string) => `<blockquote>${html}</blockquote>`;
const cells = (row: string) => [...row.matchAll(/<t[hd]>(.*?)<\/t[hd]>/gs)].map((m) => m[1]!);
const plainText = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function table(html: string): Block {
  const [head = [], ...rows] = [...html.matchAll(/<tr>.*?<\/tr>/gs)].map((m) => cells(m[0]));
  return block("Table", { columns: head.map((label) => ({ label: plainText(label) })), rows: rows.map((row) => ({ cells: row.map((text) => ({ text: plainText(text) })) })), rowHeader: true, responsive: "stack" });
}

const icon = String.raw`\p{Extended_Pictographic}\uFE0F?`;

/** The live page puts an emoji beside a title and a text, in a box. A paragraph that opens with a bold label or an emoji is a box too. */
const withBoxes = (html: string) =>
  html
    .replace(new RegExp(`<p>(${icon})</p>\\n<p>([^\\n]*)</p>(?:\\n<p>([^\\n]*)</p>)?`, "gu"), (_, emoji, title, text) =>
      text && title.length < 40 ? box(`<p>${emoji} <strong>${title}</strong></p><p>${text}</p>`) : `${box(`<p>${emoji} ${title}</p>`)}${text ? `\n<p>${text}</p>` : ""}`)
    .replace(new RegExp(`<h3>(${icon}[^\\n]*)</h3>\\n<p>([^\\n]*)</p>`, "gu"), (_, title, text) => box(`<p><strong>${title}</strong></p><p>${text}</p>`))
    .replace(new RegExp(`^<p>(?:<strong>[^<]*:</strong>|${icon} )[^\\n]*</p>$`, "gmu"), box)
    .replace(/^(?:<p>[^\n]*<\/p>\n)+(?=<h2>)/, (intro) => `${box(intro.trim().replaceAll("\n", ""))}\n`);

const contactBox = (html: string) => html.replace(/(?:<p>[^\n]*<\/p>\n?){4}$/, (lines) => (lines.includes("mailto:") && lines.includes("tel:") ? box(lines.trim().replaceAll("\n", "")) : lines));

const text = (body: string, fields: Record<string, unknown> = {}) => copyText(body, { size: { base: "-1", md: "0" }, tone: "90", ...fields });
const heading = (html: string) => title(plainText(html), { size: { base: 1, md: 2 }, weight: "600", mb: 0 });
const rule = (tune: Record<string, unknown>) => block("Divider", { spacing: "xs", tune: { base: tune } });

/** One text for as many articles as follow each other; remarks, tables and small print are blocks of their own. */
const articles = (html: string): Block[] => [
  ...html
    .split(/(<table>.*?<\/table>|<blockquote>.*?<\/blockquote>|<p><(?:em|small)>.*?<\/(?:em|small)><\/p>)/gs)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith("<table>")) return table(part);
      if (part.startsWith("<blockquote>")) return block("Callout", { body: part.replace(/^<blockquote>|<\/blockquote>$/g, ""), tone: "note", showIcon: false });
      if (/^<p><(em|small)>/.test(part)) return lead(plainText(part), { size: "-1", align: "start", tone: "90", italic: part.startsWith("<p><em>") ? "on" : "off" });
      return text(part);
    }),
  block("Divider", { spacing: "xs", tune: { base: { mb: 28.75 }, md: { mb: 40 } } }),
];

/** Company details come as a label and a value in separate paragraphs, an address as three lines. */
function details(html: string): Block[] {
  const parts = [...html.matchAll(/(<h2>.*?<\/h2>)\n((?:<p>.*?<\/p>\n?)+)/g)];
  return parts.flatMap(([, name, body], i) => {
    const lines = [...body!.matchAll(/<p>(.*?)<\/p>/g)].map((m) => m[1]!);
    const note = i === parts.length - 1 && lines.length % 2 ? [block("Callout", { body: `<p>${lines.pop()}</p>`, tone: "note", showIcon: false })] : [];
    const content = lines.length % 2
      ? [text(`<p>${lines.join("<br>")}</p>`, { weight: "500" })]
      : [block("Grid", { columns: { base: 1, md: 2, lg: 2 }, gap: "sm" }, lines.flatMap((label, n) => (n % 2 ? [] : [text(`<p>${label}</p><p>${lines[n + 1]}</p>`, { weight: "500", leading: "normal" })])))];
    return [block("Container", { scheme: "cream", surface: "panel", padding: "md", radius: { step: "md" }, border: true, gap: "sm" }, [heading(name!), ...content]), ...note];
  });
}

/** The text of one document, in blocks. Only the terms have paragraphs in small type: one under a list, in italics, and one under 10.1. */
async function body({ id, file }: LegalDocument): Promise<Block[]> {
  const html = (await readText(`legal/${file}`)).trim();
  if (id === "wettelijke-info") return details(html.replace(/<p>\p{Extended_Pictographic}\uFE0F?<\/p>\n/gu, ""));
  if (id === "algemene-voorwaarden") return articles(contactBox(html.replace(/(<\/ul>\n<p>)(?!<strong>)([^\n]*)(<\/p>\n<p><strong>)/, "$1<em>$2</em>$3").replace(/(<strong>10\.1<\/strong>[^\n]*\n<p>)([^\n]*)(<\/p>)/, "$1<small>$2</small>$3")));
  return articles(withBoxes(contactBox(html)));
}

const icons: Record<string, string> = { "algemene-voorwaarden": "glyph:scroll", "wettelijke-info": "scale", privacybeleid: "shield", cookiebeleid: "glyph:cookie", gebruiksvoorwaarden: "file-text", reviewbeleid: "star" };

export const legalTab = (doc: LegalDocument) => ({ label: doc.label, shortLabel: doc.shortLabel, icon: icons[doc.id] ?? "file-text", anchor: doc.id });

/**
 * What a tab opens: the document's title, what it is, its date and its text. `updated` is the live label before the date.
 * The card around it is the panel of the tab, styled by the page.
 */
export const legalText = async (doc: LegalDocument, updated: string): Promise<Block[]> => [
  title(doc.title, { size: { base: 3, md: 4 }, weight: "700", align: "center", mb: -4 }),
  lead(doc.subtitle, { size: { base: "-1", md: "0" }, tone: "70" }),
  ...(doc.lastUpdated ? [copyText(`${updated}${doc.lastUpdated}`, { align: "center", size: "-2", tone: "50", leading: "inherit", tune: { base: { mt: -5 } } })] : []),
  rule({ mt: 19, mb: 20 }),
  ...(await body(doc)),
];
