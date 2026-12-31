import { brotliDecompressSync, inflateSync } from "node:zlib";

/** Reads what a font file says about itself, so an upload lands under the right family, weight and style. */

export type FontFacts = {
  family: string;
  /** One weight, or a variable font's range as CSS writes it ("200 900"). */
  weight: number | string;
  style: "normal" | "italic";
  /** Generic stack that resembles the font while it loads. */
  fallback: string;
};

const FALLBACK = { sans: "system-ui, sans-serif", serif: "Georgia, serif", mono: "ui-monospace, monospace" };
/** Guards against a small file that unpacks into gigabytes. */
const MAX_UNPACKED = 40e6;

/** Tags a WOFF2 directory names by number, up to the last one read here. */
const WOFF2_TAGS =
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar".split(" ");

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const tagAt = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));

type Tables = (tag: string) => Uint8Array | null;

function sfntTables(b: Uint8Array): Tables {
  const v = view(b);
  const at = new Map<string, [number, number]>();
  for (let i = 0; i < v.getUint16(4); i++) at.set(tagAt(b, 12 + i * 16), [v.getUint32(20 + i * 16), v.getUint32(24 + i * 16)]);
  return (tag) => {
    const t = at.get(tag);
    return t ? b.subarray(t[0], t[0] + t[1]) : null;
  };
}

function woffTables(b: Uint8Array): Tables {
  const v = view(b);
  const at = new Map<string, number>();
  for (let i = 0; i < v.getUint16(12); i++) at.set(tagAt(b, 44 + i * 20), 44 + i * 20);
  return (tag) => {
    const entry = at.get(tag);
    if (entry === undefined) return null;
    const [offset, packed, size] = [v.getUint32(entry + 4), v.getUint32(entry + 8), v.getUint32(entry + 12)];
    const data = b.subarray(offset, offset + packed);
    return packed < size ? inflateSync(data, { maxOutputLength: MAX_UNPACKED }) : data;
  };
}

function woff2Tables(b: Uint8Array): Tables {
  const v = view(b);
  let p = 48;
  const length = () => {
    let n = 0;
    for (let i = 0; i < 5; i++) {
      const byte = v.getUint8(p++);
      n = n * 128 + (byte & 127);
      if (byte < 128) return n;
    }
    throw new Error("Bad WOFF2 length");
  };
  const at = new Map<string, [number, number]>();
  let offset = 0;
  for (let i = 0; i < v.getUint16(12); i++) {
    const flags = v.getUint8(p++);
    let tag = WOFF2_TAGS[flags & 63] ?? "";
    if ((flags & 63) === 63) {
      tag = tagAt(b, p);
      p += 4;
    }
    const version = flags >> 6;
    let size = length();
    // glyf and loca are transformed at version 0, every other table at any version but 0.
    if (tag === "glyf" || tag === "loca" ? version !== 3 : version !== 0) size = length();
    at.set(tag, [offset, size]);
    offset += size;
  }
  const data = brotliDecompressSync(b.subarray(p, p + v.getUint32(20)), { maxOutputLength: MAX_UNPACKED });
  return (tag) => {
    const t = at.get(tag);
    return t ? data.subarray(t[0], t[0] + t[1]) : null;
  };
}

/** English name record, Windows encoding first. */
function nameOf(table: Uint8Array, id: number): string | null {
  const v = view(table);
  const strings = v.getUint16(4);
  let best: { rank: number; text: string } | null = null;
  for (let i = 0; i < v.getUint16(2); i++) {
    const r = 6 + i * 12;
    if (v.getUint16(r + 6) !== id) continue;
    const [platform, language] = [v.getUint16(r), v.getUint16(r + 4)];
    const raw = table.subarray(strings + v.getUint16(r + 10), strings + v.getUint16(r + 10) + v.getUint16(r + 8));
    const rank = platform === 3 ? (language === 0x409 ? 3 : 2) : platform === 0 ? 1 : 0;
    const text = new TextDecoder(platform === 1 ? "macintosh" : "utf-16be").decode(raw).replaceAll("\0", "").trim();
    if (text && (!best || rank > best.rank)) best = { rank, text };
  }
  return best?.text ?? null;
}

const WEIGHT_WORDS: [RegExp, number][] = [
  [/\b(thin|hairline)\b/i, 100],
  [/\b(extra|ultra)[ -]?light\b/i, 200],
  [/\b(semi|demi)[ -]?bold\b/i, 600],
  [/\b(extra|ultra)[ -]?bold\b/i, 800],
  [/\blight\b/i, 300],
  [/\bmedium\b/i, 500],
  [/\bbold\b/i, 700],
  [/\b(black|heavy)\b/i, 900],
];
const STYLE_WORDS = /\b(regular|roman|normal|book|italic|oblique)\b/gi;

/** Family, weight and style from words: "Brand-SemiBold-Italic" is Brand, 600, italic. */
function fromWords(name: string) {
  const words = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ");
  const hit = WEIGHT_WORDS.find(([re]) => re.test(words));
  const family = (hit ? words.replace(hit[0], "") : words).replace(STYLE_WORDS, "").replace(/\s+/g, " ").trim();
  return { family, weight: hit?.[1] ?? 400, italic: /\b(italic|oblique)\b/i.test(words) };
}

/** Falls back to the words in the filename for anything the file does not say. */
export function readFont(bytes: Uint8Array, filename: string): FontFacts {
  const guess = fromWords(filename.replace(/\.[^.]+$/, ""));
  const facts: FontFacts = { family: guess.family || filename, weight: guess.weight, style: guess.italic ? "italic" : "normal", fallback: FALLBACK.sans };
  try {
    const magic = tagAt(bytes, 0);
    const table = (magic === "wOFF" ? woffTables : magic === "wOF2" ? woff2Tables : sfntTables)(bytes);
    const names = table("name");
    if (names) {
      const typographic = nameOf(names, 16);
      // Without a typographic family, name 1 carries the weight too ("Brand Light").
      const legacy = typographic ? null : nameOf(names, 1);
      facts.family = (typographic ?? (legacy && fromWords(legacy).family)) || facts.family;
      // "Black Outline" is a drawing of its own; in the plain family it would replace Black.
      // Short words there are weight codes ("Bd", "It").
      const drawing = fromWords((typographic && nameOf(names, 17)) ?? nameOf(names, 2) ?? "").family.replace(/(?<!\S)\S{1,3}(?!\S)/g, "").trim();
      if (drawing && !table("fvar") && !facts.family.toLowerCase().includes(drawing.toLowerCase())) facts.family += ` ${drawing}`;
      facts.family = facts.family.slice(0, 80);
    }
    const os2 = table("OS/2");
    if (os2) {
      const v = view(os2);
      facts.weight = Math.min(900, Math.max(100, Math.round(v.getUint16(4) / 100) * 100));
      facts.style = v.getUint16(62) & 0x201 || guess.italic ? "italic" : "normal";
      const [kind, serif, , proportion] = os2.subarray(32, 36);
      const cls = v.getUint8(30);
      if (kind === 2 && proportion === 9) facts.fallback = FALLBACK.mono;
      else if ((kind === 2 && serif! >= 2 && serif! <= 10) || (cls >= 1 && cls <= 7 && cls !== 6)) facts.fallback = FALLBACK.serif;
    }
    const fvar = table("fvar");
    if (fvar) {
      const v = view(fvar);
      // Upright and italic variable files name themselves apart ("Brand Variable Roman").
      facts.family = facts.family.replace(/(\s+(variable|var|vf|roman|italic))+$/i, "");
      const [start, count, size] = [v.getUint16(4), v.getUint16(8), v.getUint16(10)];
      for (let i = 0; i < count; i++) {
        const axis = start + i * size;
        if (tagAt(fvar, axis) === "wght") facts.weight = `${Math.round(v.getInt32(axis + 4) / 65536)} ${Math.round(v.getInt32(axis + 12) / 65536)}`;
      }
    }
  } catch {
    // An odd or truncated table: what was read so far, and the filename, still stand.
  }
  return facts;
}
