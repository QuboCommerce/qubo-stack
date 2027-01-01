import { block, type Block } from "../../lib/build";
import { readJson, readText } from "../content";
import { paragraph } from "../copy";

export type LegalDocument = { id: string; label: string; title: string; subtitle: string; lastUpdated: string | null; file: string };
export const legalDocuments = () => readJson<LegalDocument[]>("legal/index.json");

const box = (html: string) => `<blockquote>${html}</blockquote>`;
const cells = (row: string) => [...row.matchAll(/<t[hd]>(.*?)<\/t[hd]>/gs)].map((m) => m[1]!);

/** The text editor has no tables, so a row becomes a box: its first cell as the title, the others with their column name. */
const withoutTables = (html: string) =>
  html.replace(/<table>.*?<\/table>/gs, (table) => {
    const [head = [], ...rows] = [...table.matchAll(/<tr>.*?<\/tr>/gs)].map((m) => cells(m[0]));
    return rows.map(([name, ...rest]) => box(`<p><strong>${name}</strong></p><p>${rest.map((cell, i) => `${head[i + 1]}: ${cell}`).join("<br>")}</p>`)).join("\n");
  });

const icon = String.raw`\p{Extended_Pictographic}\uFE0F?`;

/** The live page puts an emoji beside a title and a text, in a box. A paragraph that opens with a bold label or an emoji is a box too. */
const withBoxes = (html: string) =>
  html
    .replace(new RegExp(`<p>(${icon})</p>\\n<p>([^\\n]*)</p>(?:\\n<p>([^\\n]*)</p>)?`, "gu"), (_, emoji, title, text) =>
      text && title.length < 40 ? box(`<p>${emoji} <strong>${title}</strong></p><p>${text}</p>`) : `${box(`<p>${emoji} ${title}</p>`)}${text ? `\n<p>${text}</p>` : ""}`)
    .replace(new RegExp(`<h3>(${icon}[^\\n]*)</h3>\\n<p>([^\\n]*)</p>`, "gu"), (_, title, text) => box(`<p><strong>${title}</strong></p><p>${text}</p>`))
    .replace(new RegExp(`^<p>(?:<strong>[^<]*:</strong>|${icon} )[^\\n]*</p>$`, "gmu"), box)
    .replace(/^(?:<p>[^\n]*<\/p>\n)+(?=<h2>)/, (intro) => `${box(intro.trim().replaceAll("\n", ""))}\n`);

/** Company details come as a label and a value in separate paragraphs, an address as three lines. */
const asDetails = (html: string) => {
  const parts = [...html.matchAll(/(<h2>.*?<\/h2>)\n((?:<p>.*?<\/p>\n?)+)/g)];
  return parts
    .map(([, title, text], i) => {
      const lines = [...text!.matchAll(/<p>(.*?)<\/p>/g)].map((m) => m[1]!);
      const note = i === parts.length - 1 && lines.length % 2 ? box(`<p>${lines.pop()}</p>`) : "";
      const details = lines.length % 2 ? `<p><strong>${lines.join("<br>")}</strong></p>` : lines.flatMap((label, n) => (n % 2 ? [] : [`<p>${label}<br><strong>${lines[n + 1]}</strong></p>`])).join("");
      return `${box(title + details)}\n${note}`;
    })
    .join("");
};

const contactBox = (html: string) => html.replace(/(?:<p>[^\n]*<\/p>\n?){4}$/, (lines) => (lines.includes("mailto:") && lines.includes("tel:") ? box(lines.trim().replaceAll("\n", "")) : lines));

/** The rich text of one document, in blocks. Only the terms have a paragraph in small type of its own. */
async function body({ id, file }: LegalDocument): Promise<Block[]> {
  const html = (await readText(`legal/${file}`)).trim();
  const text = (value: string, fields = {}) => block("Text", { body: value, measure: "full", size: { base: "-1", md: "0" }, leading: "relaxed", ...fields });
  if (id === "wettelijke-info") return [text(asDetails(html.replace(/<p>\p{Extended_Pictographic}\uFE0F?<\/p>\n/gu, "")))];
  if (id === "algemene-voorwaarden") {
    const aside = html.replace(/(<\/ul>\n<p>)(?!<strong>)([^\n]*)(<\/p>\n<p><strong>)/, "$1<em>$2</em>$3");
    const [, before, small, after] = /^(.*<strong>10\.1<\/strong>[^\n]*\n)(<p>[^\n]*<\/p>)\n(.*)$/s.exec(aside)!;
    return [text(before!.trim()), text(small!, { size: "-1", leading: "inherit" }), text(contactBox(after!))];
  }
  return [text(withBoxes(contactBox(withoutTables(html))))];
}

/** One tab: the document's title, what it is, its date and its text. `updated` is the live label before the date. */
export async function legalTab(doc: LegalDocument, updated: string) {
  const line = (text: string, size: unknown) => block("Text", { body: paragraph(text), align: "center", measure: "full", size });
  return {
    label: doc.label,
    anchor: doc.id,
    content: [
      block("Heading", { text: doc.title, level: "h2", size: { base: "3", md: "4" }, weight: "700", align: "center" }),
      line(doc.subtitle, { base: "-1", md: "0" }),
      ...(doc.lastUpdated ? [line(`${updated}${doc.lastUpdated}`, "-2")] : []),
      ...(await body(doc)),
    ],
  };
}
