import { describe, expect, test } from "bun:test";
import { assetIdFromUrl, checkFile, cleanFilename, exceedsLimit, extOf, formatBytes, isLargeVideo, mediaKeyFromPath, mediaUrl, mediaVariantUrl, parseRange, problemMessage, snapWidth } from "./index";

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
  test("takes a tab icon as it is, in the library only", () => {
    const ico = bytes(0, 0, 1, 0, 1, 0);
    expect(checkFile("media", "favicon.ico", ico)).toEqual({ ok: true, file: { ext: "ico", mime: "image/x-icon", kind: "image" } });
    expect(checkFile("media", "favicon.ico", png)).toEqual({ ok: false, problem: "content" });
    expect(checkFile("chat", "favicon.ico", ico)).toEqual({ ok: false, problem: "type" });
    const url = mediaUrl("11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222", "ico");
    expect(assetIdFromUrl(url)).toBe("22222222-2222-2222-2222-222222222222");
    expect(mediaVariantUrl(url, 160)).toBeNull();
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

describe("video uploads", () => {
  test("takes QuickTime with and without a file type box", () => {
    const mov = { ok: true, file: { ext: "mov", mime: "video/quicktime", kind: "video" } } as const;
    expect(checkFile("media", "Clip.MOV", bytes(0, 0, 0, 0x14, "ftypqt  "))).toEqual(mov);
    expect(checkFile("media", "old.mov", bytes(0, 0, 0, 8, "wide", 0, 0, 0, 0, "mdat"))).toEqual(mov);
    expect(checkFile("media", "fake.mov", png)).toEqual({ ok: false, problem: "content" });
    expect(checkFile("inbox", "clip.mov", bytes(0, 0, 0, 0x14, "ftypqt  "))).toEqual({ ok: false, problem: "type" });
  });
  test("refuses videos over 200 MB and warns over 25 MB", () => {
    expect(exceedsLimit("media", "a.mp4", 200_000_000)).toBe(false);
    expect(exceedsLimit("media", "a.mp4", 200_000_001)).toBe(true);
    expect(isLargeVideo("video", 25_000_000)).toBe(false);
    expect(isLargeVideo("video", 25_000_001)).toBe(true);
    expect(isLargeVideo("image", 25_000_001)).toBe(false);
  });
  test("the size message names the limit for that kind of file", () => {
    expect(problemMessage("size", "a.mp4", "media")).toContain("max 200 MB");
    expect(problemMessage("size", "a.jpg", "media")).toContain("max 20 MB");
  });
});

describe("parseRange", () => {
  test.each([
    ["bytes=0-99", { start: 0, end: 99 }],
    ["bytes=900-", { start: 900, end: 999 }],
    ["bytes=990-5000", { start: 990, end: 999 }],
    ["bytes=-100", { start: 900, end: 999 }],
    ["bytes=-5000", { start: 0, end: 999 }],
    ["Bytes=0-0", { start: 0, end: 0 }],
  ])("%s of 1000 bytes", (header, range) => {
    expect(parseRange(header, 1000)).toEqual(range);
  });
  test.each(["bytes=1000-", "bytes=1000-1001", "bytes=-0"])("%s is unsatisfiable", (header) => {
    expect(parseRange(header, 1000)).toBe("unsatisfiable");
  });
  test("nothing is satisfiable in an empty file", () => {
    expect(parseRange("bytes=0-", 0)).toBe("unsatisfiable");
    expect(parseRange("bytes=-5", 0)).toBe("unsatisfiable");
  });
  test.each([null, "", "bytes=-", "bytes=9-3", "bytes=a-b", "items=0-9", "bytes=0-1,5-6"])("%p is ignored", (header) => {
    expect(parseRange(header, 1000)).toBeNull();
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
