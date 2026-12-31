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

describe("serveMedia originals", () => {
  const org = "0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44";
  const id = "4c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e48";
  const path = [org, `${id}.mp4`];
  const root = join(import.meta.dir, "../../../.scratch", `test-storage-${Math.random().toString(36).slice(2)}`);
  const video = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
  const saved = { ...process.env };
  let mod: typeof import("./server");
  const ask = (headers: Record<string, string> = {}, method = "GET") => mod.serveMedia(path, new Request(`http://x/api/media/${path.join("/")}`, { method, headers }));
  const body = async (res: Response) => new Uint8Array(await res.arrayBuffer());

  beforeAll(async () => {
    process.env.STORAGE_DIR = root;
    mod = await import("./server");
    mod.resetStorageForTests();
    await mod.storage().put(`media/${path.join("/")}`, video, "video/mp4");
  });
  afterAll(async () => {
    for (const k of ["STORAGE_ENDPOINT", "STORAGE_BUCKET", "STORAGE_ACCESS_KEY", "STORAGE_SECRET_KEY"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    mod.resetStorageForTests();
    await rm(root, { recursive: true, force: true });
  });

  test("the whole file advertises ranges and stays immutable", async () => {
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(res.headers.get("content-length")).toBe("1000");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await body(res)).toEqual(video);
  });

  test("a range returns only those bytes", async () => {
    const res = await ask({ range: "bytes=100-199" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 100-199/1000");
    expect(res.headers.get("content-length")).toBe("100");
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await body(res)).toEqual(video.slice(100, 200));
    const tail = await ask({ range: "bytes=-10" });
    expect(tail.headers.get("content-range")).toBe("bytes 990-999/1000");
    expect(await body(tail)).toEqual(video.slice(990));
  });

  test("416 past the end, whole file for several ranges", async () => {
    const past = await ask({ range: "bytes=1000-" });
    expect(past.status).toBe(416);
    expect(past.headers.get("content-range")).toBe("bytes */1000");
    expect(past.headers.get("cache-control")).toBe("no-store");
    const multi = await ask({ range: "bytes=0-1,5-6" });
    expect(multi.status).toBe(200);
    expect((await body(multi)).byteLength).toBe(1000);
  });

  test("HEAD describes the whole file without a body", async () => {
    const res = await ask({ range: "bytes=0-99" }, "HEAD");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-length")).toBe("1000");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(res.body).toBeNull();
    expect((await mod.serveMedia([org, `${id}.webm`], new Request("http://x/", { method: "HEAD" }))).status).toBe(404);
  });

  test("conditional requests", async () => {
    const etag = (await ask()).headers.get("etag")!;
    const same = await ask({ "if-none-match": `"other", W/${etag}`, range: "bytes=0-99" });
    expect(same.status).toBe(304);
    expect(same.headers.get("etag")).toBe(etag);
    expect(same.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect((await ask({ "if-range": etag, range: "bytes=0-99" })).status).toBe(206);
    expect((await ask({ "if-range": '"other"', range: "bytes=0-99" })).status).toBe(200);
  });

  test("a bucket is asked for the range only", async () => {
    const seen: (string | null)[] = [];
    const bucket = Bun.serve({
      port: 0,
      fetch(req) {
        if (req.method === "HEAD") return new Response(null, { headers: { "content-length": "1000" } });
        seen.push(req.headers.get("range"));
        return new Response(video.slice(100, 200), { status: 206, headers: { "content-range": "bytes 100-199/1000" } });
      },
    });
    try {
      Object.assign(process.env, { STORAGE_ENDPOINT: `http://127.0.0.1:${bucket.port}`, STORAGE_BUCKET: "b", STORAGE_ACCESS_KEY: "k", STORAGE_SECRET_KEY: "s" });
      mod.resetStorageForTests();
      const res = await ask({ range: "bytes=100-199" });
      expect([res.status, res.headers.get("content-range"), res.headers.get("content-length")]).toEqual([206, "bytes 100-199/1000", "100"]);
      expect(await body(res)).toEqual(video.slice(100, 200));
      expect(seen).toEqual(["bytes=100-199"]);
    } finally {
      await bucket.stop(true);
    }
  });
});

describe("app icons", () => {
  const org = "0b6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e44";
  const cutout = "4c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e48";
  const photo = "5c6a1c3e-8f1d-4a52-9d3e-2b7c9f0a1e49";
  const root = join(import.meta.dir, "../../../.scratch", `test-storage-${Math.random().toString(36).slice(2)}`);
  const url = (id: string, ext: string) => `/api/media/${org}/${id}.${ext}`;
  let mod: typeof import("./server");
  let sharp: typeof import("sharp").default;

  beforeAll(async () => {
    process.env.STORAGE_DIR = root;
    mod = await import("./server");
    mod.resetStorageForTests();
    sharp = (await import("sharp")).default;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect width="20" height="10" fill="#ff0000"/></svg>';
    await mod.storage().put(`media/${org}/${cutout}.svg`, new TextEncoder().encode(svg), "image/svg+xml");
    await mod.storage().put(`media/${org}/${photo}.jpg`, new Uint8Array(await sharp({ create: { width: 900, height: 900, channels: 3, background: "#0000ff" } }).jpeg().toBuffer()), "image/jpeg");
  });
  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
    mod.resetStorageForTests();
  });

  const pixels = async (res: Response) => {
    const { data, info } = await sharp(new Uint8Array(await res.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { info, at: (x: number, y: number) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)] };
  };

  test("draws a wide SVG on a square with see-through edges", async () => {
    const res = await mod.serveAppIcon(url(cutout, "svg"), "icon-512", "#ccbca9");
    expect(res.headers.get("content-type")).toBe("image/png");
    const { info, at } = await pixels(res);
    expect([info.width, info.height]).toEqual([512, 512]);
    expect(at(256, 256)).toEqual([255, 0, 0, 255]);
    expect(at(256, 10)[3]).toBe(0);
  });

  test("keeps a cut-out inside the safe zone of a maskable icon", async () => {
    const { at } = await pixels(await mod.serveAppIcon(url(cutout, "svg"), "maskable-512", "#ccbca9"));
    expect(at(0, 0)).toEqual([0xcc, 0xbc, 0xa9, 255]);
    expect(at(256 - 150, 256)).toEqual([0xcc, 0xbc, 0xa9, 255]);
    expect(at(256 - 130, 256)).toEqual([255, 0, 0, 255]);
  });

  test("lets a photo fill the Apple icon, and caches per colour", async () => {
    const { info, at } = await pixels(await mod.serveAppIcon(url(photo, "jpg"), "apple-180", "#ccbca9"));
    expect(info.width).toBe(180);
    expect(at(1, 1)[2]).toBeGreaterThan(250);
    expect(await mod.storage().size(`variants/${org}/${photo}/app-apple-180-ccbca9.png`)).toBeGreaterThan(0);
  });

  test("refuses anything but library pictures", async () => {
    for (const bad of [null, "https://example.com/logo.png", url(photo, "mp4")]) expect((await mod.serveAppIcon(bad, "icon-192", "#ccbca9")).status).toBe(404);
  });
});
