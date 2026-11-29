import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.QUBO_PREVIEW_SECRET = "test-secret";
const dir = await mkdtemp(join(tmpdir(), "qubo-storage-"));
process.env.STORAGE_DIR = dir;
const { dimensions, signFile, storage, verifyFile } = await import("./server");

describe("disk driver", () => {
  test("put, get, delete", async () => {
    const s = storage();
    await s.put("media/a/b.txt", new TextEncoder().encode("hello"), "text/plain");
    const got = await s.get("media/a/b.txt");
    expect(got?.size).toBe(5);
    expect(await new Response(got!.body).text()).toBe("hello");
    await s.delete("media/a/b.txt");
    expect(await s.get("media/a/b.txt")).toBeNull();
    await expect(s.put("../escape.txt", new Uint8Array([1]), "text/plain")).rejects.toThrow();
    await rm(dir, { recursive: true, force: true });
  });
});

describe("signed links", () => {
  test("verify until expiry, bound to the key", () => {
    const now = 1_760_000_000_000;
    const { exp, sig } = signFile("inbox/x/y.pdf", 60_000, now);
    expect(verifyFile("inbox/x/y.pdf", String(exp), sig, now)).toBe(true);
    expect(verifyFile("inbox/x/z.pdf", String(exp), sig, now)).toBe(false);
    expect(verifyFile("inbox/x/y.pdf", String(exp), sig, now + 120_000)).toBe(false);
    expect(verifyFile("inbox/x/y.pdf", null, sig, now)).toBe(false);
  });
});

test("dimensions of a 1×1 png", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  expect(dimensions(new Uint8Array(png))).toEqual({ width: 1, height: 1 });
  expect(dimensions(new Uint8Array([1, 2, 3]))).toBeNull();
});

describe("serveMedia variants", () => {
  const org = "0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44";
  const id = "1c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e45";
  const svgId = "2c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e46";
  const gifId = "3c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e47";
  const root = join(import.meta.dir, "../../../.scratch", `test-storage-${Math.random().toString(36).slice(2)}`);
  const req = (path: string, accept = "image/webp,*/*") => new Request(`http://x/api/media/${path}`, { headers: { accept } });
  let mod: typeof import("./server");
  let original: Uint8Array;

  beforeAll(async () => {
    process.env.STORAGE_DIR = root;
    mod = await import("./server");
    mod.resetStorageForTests();
    const sharp = (await import("sharp")).default;
    original = new Uint8Array(await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#3366aa" } }).jpeg().toBuffer());
    await mod.storage().put(`media/${org}/${id}.jpg`, original, "image/jpeg");
    await mod.storage().put(`media/${org}/${svgId}.svg`, new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/svg+xml");
    await mod.storage().put(`media/${org}/${gifId}.gif`, new TextEncoder().encode("GIF89a"), "image/gif");
  });
  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  const meta = async (res: Response) => (await import("sharp")).default(new Uint8Array(await res.arrayBuffer())).metadata();

  test("resizes to the snapped width as WebP and caches it", async () => {
    const res = await mod.serveMedia([org, `${id}.jpg`], req(`${org}/${id}.jpg?w=500`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("vary")).toBe("Accept");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const len = Number(res.headers.get("content-length"));
    const m = await meta(res);
    expect([m.format, m.width, m.height]).toEqual(["webp", 640, 427]);
    const cachedFile = join(root, "variants", org, id, "640.webp");
    expect((await stat(cachedFile)).size).toBe(len);
    // Swap the cached bytes: a second request must come from the variant file, not a fresh resize.
    await writeFile(cachedFile, "cached");
    const again = await mod.serveMedia([org, `${id}.jpg`], req(`${org}/${id}.jpg?w=600`));
    expect(await again.text()).toBe("cached");
  });

  test("JPEG for browsers without WebP, width capped at 1920", async () => {
    const jpg = await mod.serveMedia([org, `${id}.jpg`], req(`${org}/${id}.jpg?w=300`, "image/jpeg"));
    expect(jpg.headers.get("content-type")).toBe("image/jpeg");
    expect((await meta(jpg)).width).toBe(320);
    const big = await mod.serveMedia([org, `${id}.jpg`], req(`${org}/${id}.jpg?w=99999`));
    expect((await meta(big)).width).toBe(1920);
  });

  test("original without a usable w, and for SVG and GIF", async () => {
    for (const q of ["", "?w=abc", "?w=0"]) {
      const res = await mod.serveMedia([org, `${id}.jpg`], req(`${org}/${id}.jpg${q}`));
      expect(res.headers.get("content-type")).toBe("image/jpeg");
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(original);
    }
    expect(new Uint8Array(await (await mod.serveMedia([org, `${id}.jpg`])).arrayBuffer())).toEqual(original);
    const svg = await mod.serveMedia([org, `${svgId}.svg`], req(`${org}/${svgId}.svg?w=640`));
    expect(svg.headers.get("content-type")).toBe("image/svg+xml");
    expect(await svg.text()).toContain("<svg");
    const gif = await mod.serveMedia([org, `${gifId}.gif`], req(`${org}/${gifId}.gif?w=640`));
    expect([gif.headers.get("content-type"), await gif.text()]).toEqual(["image/gif", "GIF89a"]);
  });

  test("concurrent requests for one variant resize once", async () => {
    const all = await Promise.all(Array.from({ length: 5 }, () => mod.serveMedia([org, `${id}.jpg`], req(`${org}/${id}.jpg?w=800`))));
    const sizes = new Set(all.map((r) => r.headers.get("content-length")));
    expect(sizes.size).toBe(1);
    expect((await meta(all[0]!)).width).toBe(800);
  });
});
