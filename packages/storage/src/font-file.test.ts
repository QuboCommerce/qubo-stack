import { describe, expect, test } from "bun:test";
import { deflateSync } from "node:zlib";
import { readFont } from "./font-file";
import { checkFile } from "./index";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const u32 = (n: number) => [...u16(n >>> 16), ...u16(n & 0xffff)];

function nameTable(names: Record<number, string>) {
  const text = Object.values(names).map((n) => [...n].flatMap((c) => u16(c.charCodeAt(0))));
  let at = 0;
  const records = Object.keys(names).flatMap((id, i) => {
    const r = [...u16(3), ...u16(1), ...u16(0x409), ...u16(Number(id)), ...u16(text[i]!.length), ...u16(at)];
    at += text[i]!.length;
    return r;
  });
  return [...u16(0), ...u16(text.length), ...u16(6 + records.length), ...records, ...text.flat()];
}
function os2Table(weight: number, italic: boolean, serif = false) {
  const t = new Array<number>(78).fill(0);
  t.splice(4, 2, ...u16(weight));
  if (serif) t.splice(32, 2, 2, 3);
  t.splice(62, 2, ...u16(italic ? 1 : 64));
  return t;
}
const fvarTable = (min: number, max: number) => [...u16(1), ...u16(0), ...u16(16), ...u16(2), ...u16(1), ...u16(20), ...u16(0), ...u16(0), ...ascii("wght"), ...u32(min * 65536), ...u32(400 * 65536), ...u32(max * 65536), ...u16(0), ...u16(256)];

function ttf(tables: Record<string, number[]>) {
  const entries = Object.entries(tables);
  let at = 12 + entries.length * 16;
  const dir = entries.flatMap(([tag, data]) => {
    const e = [...ascii(tag), ...u32(0), ...u32(at), ...u32(data.length)];
    at += data.length;
    return e;
  });
  return new Uint8Array([0, 1, 0, 0, ...u16(entries.length), 0, 0, 0, 0, 0, 0, ...dir, ...entries.flatMap(([, d]) => d)]);
}
function woff(tables: Record<string, number[]>) {
  const entries = Object.entries(tables).map(([tag, data]) => ({ tag, size: data.length, packed: [...deflateSync(new Uint8Array(data))] }));
  let at = 44 + entries.length * 20;
  const dir = entries.flatMap((e) => {
    const r = [...ascii(e.tag), ...u32(at), ...u32(e.packed.length), ...u32(e.size), ...u32(0)];
    at += e.packed.length;
    return r;
  });
  return new Uint8Array([...ascii("wOFF"), ...u32(0x10000), ...u32(0), ...u16(entries.length), ...new Array<number>(30).fill(0), ...dir, ...entries.flatMap((e) => e.packed)]);
}

describe("readFont", () => {
  test("family, weight and style come from the file, not its name", () => {
    const file = ttf({ name: nameTable({ 1: "Brand Light", 16: "Brand" }), "OS/2": os2Table(300, true, true) });
    expect(readFont(file, "download-1.ttf")).toEqual({ family: "Brand", weight: 300, style: "italic", fallback: "Georgia, serif" });
  });
  test("a family name that carries the weight loses it, so every cut lands in one family", () => {
    expect(readFont(ttf({ name: nameTable({ 1: "Brand ExtraBold" }), "OS/2": os2Table(800, false) }), "x.ttf")).toMatchObject({ family: "Brand", weight: 800, style: "normal" });
  });
  test("a drawing of its own gets its own family instead of replacing the plain cut", () => {
    expect(readFont(ttf({ name: nameTable({ 16: "Brand", 17: "Black Outline Italic" }), "OS/2": os2Table(900, true) }), "x.ttf")).toMatchObject({ family: "Brand Outline", weight: 900 });
  });
  test("variable files give their weight range and share one family", () => {
    const file = ttf({ name: nameTable({ 16: "Brand Variable Roman", 17: "Regular" }), "OS/2": os2Table(400, false), fvar: fvarTable(200, 900) });
    expect(readFont(file, "x.ttf")).toMatchObject({ family: "Brand", weight: "200 900", style: "normal" });
    expect(readFont(file, "Brand-Variable-Italic.ttf").style).toBe("italic");
  });
  test("reads compressed WOFF tables", () => {
    expect(readFont(woff({ name: nameTable({ 1: "Brand".padEnd(60, "d") }), "OS/2": os2Table(600, false) }), "x.woff")).toMatchObject({ weight: 600 });
  });
  test("falls back to the filename when the file says nothing", () => {
    expect(readFont(new Uint8Array([0, 1, 0, 0]), "My-Brand-SemiBoldItalic.ttf")).toMatchObject({ family: "My Brand", weight: 600, style: "italic" });
  });
});

test("fonts go through their own profile and are sniffed", () => {
  const file = ttf({});
  expect(checkFile("fonts", "a.ttf", file)).toMatchObject({ ok: true, file: { mime: "font/ttf" } });
  expect(checkFile("media", "a.ttf", file)).toEqual({ ok: false, problem: "type" });
  expect(checkFile("fonts", "a.woff2", file)).toEqual({ ok: false, problem: "content" });
});
