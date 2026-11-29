import { describe, expect, test } from "bun:test";
import { assetIdFromUrl, checkFile, cleanFilename, extOf, formatBytes, mediaKeyFromPath, mediaUrl, mediaVariantUrl, snapWidth } from "./index";

const bytes = (...b: (number | string)[]) => new Uint8Array(b.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));
const png = bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a);
const jpg = bytes(0xff, 0xd8, 0xff, 0xe0);

describe("checkFile", () => {
  test("media takes plain documents but not office files or scripts", () => {
    expect(checkFile("media", "notes.md", bytes("# Hi")).ok).toBe(true);
    expect(checkFile("media", "data.json", bytes('{"a":1}')).ok).toBe(true);
    expect(checkFile("media", "data.json", bytes("{nope")).ok).toBe(false);
    expect(checkFile("media", "list.csv", bytes("a,b")).ok).toBe(true);
    expect(checkFile("media", "doc.docx", bytes(0x50, 0x4b, 0x03, 0x04)).ok).toBe(false);
    expect(checkFile("media", "run.sh", bytes("#!/bin/sh")).ok).toBe(false);
  });
  test("accepts matching content", () => {
    expect(checkFile("media", "Logo.PNG", png)).toEqual({ ok: true, file: { ext: "png", mime: "image/png", kind: "image" } });
    expect(checkFile("media", "photo.jpeg", jpg).ok).toBe(true);
    expect(checkFile("media", "icon.svg", bytes('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>')).ok).toBe(true);
  });
  test("rejects renamed files, wrong profiles, empty and huge files", () => {
    expect(checkFile("media", "evil.png", bytes("<html><script>"))).toEqual({ ok: false, problem: "content" });
    expect(checkFile("chat", "icon.svg", bytes("<svg/>"))).toEqual({ ok: false, problem: "type" });
    expect(checkFile("media", "run.exe", bytes("MZ"))).toEqual({ ok: false, problem: "type" });
    expect(checkFile("media", "a.png", new Uint8Array())).toEqual({ ok: false, problem: "empty" });
    const big = new Uint8Array(11e6);
    big.set(png);
    expect(checkFile("chat", "a.png", big)).toEqual({ ok: false, problem: "size" });
  });
});

describe("names and keys", () => {
  test("extensions and filenames", () => {
    expect(extOf("A.JPEG")).toBe("jpg");
    expect(extOf("noext")).toBe("");
    expect(cleanFilename('C:\\fakepath\\my "photo".png')).toBe("my photo.png");
    expect(cleanFilename("../../etc/passwd")).toBe("passwd");
  });
  test("media paths only map to library files", () => {
    const org = "0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44";
    const id = "1c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e45";
    expect(mediaUrl(org, id, "png")).toBe(`/api/media/${org}/${id}.png`);
    expect(mediaKeyFromPath(`${org}/${id}.png`)).toEqual({ key: `media/${org}/${id}.png`, ext: "png", assetId: id });
    expect(mediaKeyFromPath(`../inbox/${id}.png`)).toBeNull();
    expect(mediaKeyFromPath(`${org}/${id}.exe`)).toBeNull();
  });
  test("asset ids come from relative or absolute media URLs only", () => {
    const org = "0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44";
    const id = "1c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e45";
    expect(assetIdFromUrl(`/api/media/${org}/${id}.jpg`)).toBe(id);
    expect(assetIdFromUrl(`https://shop.be/api/media/${org}/${id.toUpperCase()}.JPG?v=2`)).toBe(id);
    expect(assetIdFromUrl("/api/legacy-assets/A77006.JPG")).toBeNull();
    expect(assetIdFromUrl(`/api/media/${org}/${id}.exe`)).toBeNull();
  });
});

test("formatBytes", () => {
  expect(formatBytes(512)).toBe("512 B");
  expect(formatBytes(2048)).toBe("2 KB");
  expect(formatBytes(5.5 * 1024 ** 2)).toBe("5.5 MB");
});

describe("image variants", () => {
  const org = "0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44";
  const id = "1c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e45";
  test("snapWidth rounds up to a known width and caps at the largest", () => {
    expect(snapWidth(1)).toBe(160);
    expect(snapWidth(160)).toBe(160);
    expect(snapWidth(161)).toBe(320);
    expect(snapWidth(500)).toBe(640);
    expect(snapWidth(1921)).toBe(1920);
    expect(snapWidth(99999)).toBe(1920);
    expect(snapWidth(0)).toBeNull();
    expect(snapWidth(-5)).toBeNull();
    expect(snapWidth(Number.NaN)).toBeNull();
    expect(snapWidth(Number.POSITIVE_INFINITY)).toBeNull();
  });
  test("mediaVariantUrl only rewrites raster library URLs", () => {
    expect(mediaVariantUrl(`/api/media/${org}/${id}.jpg`, 500)).toBe(`/api/media/${org}/${id}.jpg?w=640`);
    expect(mediaVariantUrl(`https://shop.be/api/media/${org}/${id}.WEBP?v=2&w=160#top`, 2000)).toBe(`https://shop.be/api/media/${org}/${id}.WEBP?v=2&w=1920#top`);
    expect(mediaVariantUrl(`/api/media/${org}/${id}.jpeg`, 100)).toBe(`/api/media/${org}/${id}.jpeg?w=160`);
    expect(mediaVariantUrl(`/api/media/${org}/${id}.svg`, 500)).toBeNull();
    expect(mediaVariantUrl(`/api/media/${org}/${id}.gif`, 500)).toBeNull();
    expect(mediaVariantUrl(`/api/media/${org}/${id}.mp4`, 500)).toBeNull();
    expect(mediaVariantUrl("/api/legacy-assets/A77006.JPG", 500)).toBeNull();
    expect(mediaVariantUrl(`/x/api/media/${org}/${id}.jpg`, 500)).toBeNull();
    expect(mediaVariantUrl(`/api/media/${org}/${id}.jpg`, 0)).toBeNull();
  });
});
