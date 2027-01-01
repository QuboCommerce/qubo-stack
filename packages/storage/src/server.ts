import { createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { AwsClient } from "aws4fetch";
import { imageSize } from "image-size";

export * from "./index";
import { APP_ICONS, appIconKey, appIconSource, FILE_TYPES, mediaKeyFromPath, parseRange, RASTER_EXTS, serveHeaders, snapWidth, variantKey, type AppIconName, type ByteRange, type VariantFormat } from "./index";

/** `size` is the length of `body`: the range when one was asked for, otherwise the whole file. */
export type StoredFile = { body: ReadableStream<Uint8Array>; size: number };

export interface StorageDriver {
  readonly name: "disk" | "s3";
  put(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  /** The file as a stream, or only `range` of it. The range must lie inside the file. */
  get(key: string, range?: ByteRange): Promise<StoredFile | null>;
  /** Size in bytes without opening the file, or null when it doesn't exist. */
  size(key: string): Promise<number | null>;
  delete(key: string): Promise<void>;
}

export class StorageNotConfigured extends Error {
  constructor() {
    super("File storage isn't configured: set STORAGE_DIR (local disk) or STORAGE_ENDPOINT + STORAGE_BUCKET (S3).");
  }
}

const safeKey = (key: string) => {
  if (!/^[a-z0-9][a-z0-9/._-]*$/i.test(key) || key.split("/").some((p) => p === ".." || p === "." || !p)) throw new Error(`Invalid storage key: ${key}`);
  return key;
};

/** One directory on the server, e.g. a Docker volume. The default for self-hosting. */
function diskDriver(root: string): StorageDriver {
  const base = resolve(root);
  const path = (key: string) => {
    const p = resolve(join(base, safeKey(key)));
    if (!p.startsWith(base + sep)) throw new Error("Invalid storage key");
    return p;
  };
  return {
    name: "disk",
    async put(key, bytes) {
      const p = path(key);
      await mkdir(dirname(p), { recursive: true });
      const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmp, bytes);
      await rename(tmp, p);
    },
    async get(key, range) {
      const size = await this.size(key);
      if (size === null) return null;
      // Counted in bytes: some Node versions count chunks by default and would read a whole video ahead of a slow client.
      const strategy = new ByteLengthQueuingStrategy({ highWaterMark: 256 * 1024 });
      const body = Readable.toWeb(createReadStream(path(key), range), { strategy }) as unknown as ReadableStream<Uint8Array>;
      return { body, size: range ? range.end - range.start + 1 : size };
    },
    async size(key) {
      const s = await stat(path(key)).catch(() => null);
      return s?.isFile() ? s.size : null;
    },
    async delete(key) {
      await rm(path(key), { force: true });
    },
  };
}

/** Any S3-compatible bucket (R2, OVH, Hetzner, Garage, MinIO…), path-style URLs. */
function s3Driver(endpoint: string, bucket: string, accessKeyId: string, secretAccessKey: string, region: string): StorageDriver {
  const aws = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region });
  const url = (key: string) => `${endpoint.replace(/\/+$/, "")}/${encodeURIComponent(bucket)}/${safeKey(key).split("/").map(encodeURIComponent).join("/")}`;
  return {
    name: "s3",
    async put(key, bytes, mime) {
      const res = await aws.fetch(url(key), { method: "PUT", body: bytes as unknown as ArrayBuffer, headers: { "content-type": mime } });
      if (!res.ok) throw new Error(`Storage PUT ${res.status}: ${(await res.text()).slice(0, 200)}`);
    },
    async get(key, range) {
      const res = await aws.fetch(url(key), range ? { headers: { range: `bytes=${range.start}-${range.end}` } } : {});
      if (res.status === 404) return null;
      if (!res.ok || !res.body || (range && res.status !== 206)) {
        await res.body?.cancel().catch(() => {});
        throw new Error(`Storage GET ${res.status}${range ? " for a range" : ""}`);
      }
      return { body: res.body, size: range ? range.end - range.start + 1 : Number(res.headers.get("content-length") ?? 0) };
    },
    async size(key) {
      const res = await aws.fetch(url(key), { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Storage HEAD ${res.status}`);
      return Number(res.headers.get("content-length") ?? 0);
    },
    async delete(key) {
      const res = await aws.fetch(url(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`Storage DELETE ${res.status}`);
    },
  };
}

let cached: StorageDriver | null = null;

/** Test hook: forget the driver so the next storage() call reads env again. */
export function resetStorageForTests() {
  cached = null;
}

/** The instance's storage, from env. S3 when STORAGE_ENDPOINT is set, otherwise STORAGE_DIR on disk. */
export function storage(): StorageDriver {
  if (cached) return cached;
  const env = (k: string) => process.env[k]?.trim() ?? "";
  if (env("STORAGE_ENDPOINT")) {
    if (!env("STORAGE_BUCKET") || !env("STORAGE_ACCESS_KEY") || !env("STORAGE_SECRET_KEY")) throw new StorageNotConfigured();
    cached = s3Driver(env("STORAGE_ENDPOINT"), env("STORAGE_BUCKET"), env("STORAGE_ACCESS_KEY"), env("STORAGE_SECRET_KEY"), env("STORAGE_REGION") || "auto");
  } else if (env("STORAGE_DIR")) {
    cached = diskDriver(env("STORAGE_DIR"));
  } else {
    throw new StorageNotConfigured();
  }
  return cached;
}

export const storageConfigured = () => {
  try {
    storage();
    return true;
  } catch {
    return false;
  }
};

/** Pixel size of an image, or null (videos, PDFs, unreadable headers). */
export function dimensions(bytes: Uint8Array): { width: number; height: number } | null {
  try {
    const d = imageSize(bytes);
    if (!d.width || !d.height) return null;
    const swap = d.orientation !== undefined && d.orientation >= 5;
    return swap ? { width: d.height, height: d.width } : { width: d.width, height: d.height };
  } catch {
    return null;
  }
}

// --------------------------------------------------------- signed links ---

const signingKey = () => {
  const secret = process.env.QUBO_PREVIEW_SECRET?.trim();
  if (!secret) throw new Error("QUBO_PREVIEW_SECRET is required to sign file links.");
  return createHmac("sha256", secret).update("qubo-files").digest();
};

/** `?exp=…&sig=…` for a private file; any app holding the shared secret can verify it. */
export function signFile(key: string, ttlMs = 10 * 60_000, now = Date.now()) {
  const exp = Math.floor((now + ttlMs) / 1000);
  const sig = createHmac("sha256", signingKey()).update(`${key}\n${exp}`).digest("base64url");
  return { exp, sig };
}

export function verifyFile(key: string, exp: string | null, sig: string | null, now = Date.now()): boolean {
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) * 1000 < now) return false;
  const expected = createHmac("sha256", signingKey()).update(`${key}\n${exp}`).digest();
  const given = Buffer.from(sig, "base64url");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// ---------------------------------------------------------------- media ---

const MIME: Record<VariantFormat, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };
/** Sources bigger than this are served as they are rather than decoded. */
const MAX_RESIZE_BYTES = 40e6;

type Sharp = typeof import("sharp").default;
let sharpLoad: Promise<Sharp | null> | null = null;
/** Loaded on the first resize only, so code that never resizes never pulls in the native binary. */
function loadSharp() {
  sharpLoad ??= import("sharp").then(
    (m) => {
      const sharp = ((m as { default?: unknown }).default ?? m) as Sharp;
      sharp.concurrency(1);
      sharp.cache(false);
      return sharp;
    },
    (e) => {
      console.warn("[media] sharp is unavailable, images are served at full size", e);
      return null;
    },
  );
  return sharpLoad;
}

/** At most two resizes at a time; a small server has few cores and little memory. */
const MAX_JOBS = 2;
let jobs = 0;
const queue: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (jobs >= MAX_JOBS) await new Promise<void>((r) => queue.push(r));
  else jobs++;
  try {
    return await fn();
  } finally {
    const next = queue.shift();
    if (next) next();
    else jobs--;
  }
}

const warned = new Set<string>();
const warnOnce = (key: string, msg: string, e?: unknown) => {
  if (warned.has(key) || warned.size > 1000) return;
  warned.add(key);
  console.warn(msg, key, e ?? "");
};

const inflight = new Map<string, Promise<Uint8Array<ArrayBuffer> | null>>();

/** The original's bytes, or null when it is gone or too big to decode. */
async function readImage(source: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const file = await storage().get(source);
  if (!file) return null;
  if (file.size > MAX_RESIZE_BYTES) {
    await file.body.cancel().catch(() => {});
    warnOnce(source, "[media] too large to resize, serving the original");
    return null;
  }
  const input = new Uint8Array(await new Response(file.body).arrayBuffer());
  return input.byteLength > MAX_RESIZE_BYTES ? null : input;
}

/** Resizes the original into `target` and stores it; null when it can't (no sharp, too big, undecodable). */
async function makeVariant(source: string, target: string, width: number, fmt: VariantFormat): Promise<Uint8Array<ArrayBuffer> | null> {
  const sharp = await loadSharp();
  const input = sharp && (await readImage(source));
  if (!sharp || !input) return null;
  try {
    const bytes = await withSlot(async () => {
      const img = sharp(input).rotate().resize({ width, withoutEnlargement: true });
      if (fmt === "webp") return img.webp({ quality: 80, effort: 4 }).toBuffer();
      if (fmt === "jpg") return img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      const meta = await sharp(input).metadata();
      return img.png({ compressionLevel: 9, palette: Boolean(meta.isPalette) }).toBuffer();
    });
    const out = new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
    await storage()
      .put(target, out, MIME[fmt])
      .catch((e) => warnOnce(target, "[media] variant not cached", e));
    return out;
  } catch (e) {
    warnOnce(source, "[media] resize failed, serving the original", e);
    return null;
  }
}

/** Format a variant is made in: WebP when the browser takes it, otherwise the source's own family. */
const variantFormat = (ext: string, accept: string): VariantFormat => (accept.includes("image/webp") || ext === "webp" ? "webp" : ext === "png" ? "png" : "jpg");

/** The `?w=` variant for a raster image, or null to fall back to the original. */
async function serveVariant(org: string, assetId: string, source: string, ext: string, width: number, accept: string): Promise<Response | null> {
  const fmt = variantFormat(ext, accept);
  const key = variantKey(org, assetId, width, fmt);
  const headers = (size: number) => ({ ...serveHeaders(MIME[fmt], size, { immutable: true }), vary: "Accept" });
  const hit = await storage().get(key);
  if (hit) return new Response(hit.body, { headers: headers(hit.size) });
  let job = inflight.get(key);
  if (!job) {
    job = makeVariant(source, key, width, fmt).finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  const bytes = await job;
  return bytes ? new Response(bytes, { headers: headers(bytes.byteLength) }) : null;
}

/**
 * How much of the square the picture's box takes. Android cuts a maskable icon to any shape
 * around a middle circle of 80%: a cut-out's corners stay inside that circle, and an opaque
 * square only loses corners of its own background.
 */
const ICON_FILL = {
  any: { opaque: 1, cutout: 1 },
  maskable: { opaque: 0.8, cutout: 0.56 },
  apple: { opaque: 1, cutout: 0.72 },
} as const;

async function makeAppIcon(source: string, target: string, name: AppIconName, background: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const sharp = await loadSharp();
  const input = sharp && (await readImage(source));
  if (!sharp || !input) return null;
  const { size, purpose } = APP_ICONS[name];
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  try {
    const bytes = await withSlot(async () => {
      let density = 72;
      if (source.endsWith(".svg")) {
        // An SVG is drawn at its own size first; ask for enough dots to never scale it up.
        const { width = size, height = size } = await sharp(input).metadata();
        density = Math.min(2400, Math.max(72, Math.ceil((72 * size) / Math.max(width, height, 1))));
      }
      const art = await sharp(input, { density }).rotate().resize({ width: size, height: size, fit: "inside" }).ensureAlpha().png().toBuffer({ resolveWithObject: true });
      const { isOpaque } = await sharp(art.data).stats();
      const square = Math.abs(art.info.width - art.info.height) <= size * 0.05;
      const box = Math.round(size * ICON_FILL[purpose][isOpaque && square ? "opaque" : "cutout"]);
      const fitted = await sharp(art.data).resize({ width: box, height: box, fit: "contain", background: clear }).toBuffer();
      const canvas = sharp({ create: { width: size, height: size, channels: 4, background: purpose === "any" ? clear : background } }).composite([{ input: fitted, gravity: "centre" }]);
      return (purpose === "any" ? canvas : canvas.flatten({ background })).png({ compressionLevel: 9 }).toBuffer();
    });
    const out = new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
    await storage()
      .put(target, out, MIME.png)
      .catch((e) => warnOnce(target, "[media] app icon not cached", e));
    return out;
  } catch (e) {
    warnOnce(source, "[media] app icon failed", e);
    return null;
  }
}

/**
 * A square PNG of a library image for an installed site, cached under `variants/`.
 * `background` (hex) shows behind maskable and Apple icons. 404 when the image is no library picture.
 */
export async function serveAppIcon(url: string | null | undefined, name: AppIconName, background: string): Promise<Response> {
  const source = appIconSource(url);
  if (!source || !/^#[0-9a-f]{6}$/i.test(background)) return new Response("Not found", { status: 404 });
  const headers = (size: number) => serveHeaders(MIME.png, size, { immutable: true });
  try {
    const key = appIconKey(source.org, source.assetId, name, background);
    const hit = await storage().get(key);
    if (hit) return new Response(hit.body, { headers: headers(hit.size) });
    let job = inflight.get(key);
    if (!job) {
      job = makeAppIcon(source.key, key, name, background).finally(() => inflight.delete(key));
      inflight.set(key, job);
    }
    const bytes = await job;
    return bytes ? new Response(bytes, { headers: headers(bytes.byteLength) }) : new Response("Not found", { status: 404 });
  } catch (e) {
    if (e instanceof StorageNotConfigured) return new Response("Storage is not configured", { status: 503 });
    console.error("[media] app icon failed", source.key, e);
    return new Response("Unavailable", { status: 502 });
  }
}

const listsTag = (header: string, etag: string) => header.trim() === "*" || header.split(",").some((t) => t.trim().replace(/^W\//, "") === etag);

/** The stored file as it is, with byte ranges (Safari plays no video without them), `HEAD` and `If-None-Match`. */
async function serveOriginal(key: string, ext: string, assetId: string, request: Request | undefined, extra: Record<string, string>): Promise<Response> {
  // The bytes behind an id never change, so the id is a strong validator.
  const etag = `"${assetId}"`;
  const headers = (size: number) => ({ ...serveHeaders(FILE_TYPES[ext]!.mime, size, { immutable: true }), "accept-ranges": "bytes", etag, ...extra });
  const asked = (name: string) => request?.headers.get(name) ?? null;
  const notFound = () => new Response("Not found", { status: 404 });

  const known = asked("if-none-match");
  const head = request?.method === "HEAD";
  const ifRange = asked("if-range");
  const wanted = !head && (ifRange === null || ifRange.trim() === etag) ? asked("range") : null;

  if (known || head || wanted) {
    const size = await storage().size(key);
    if (size === null) return notFound();
    if (known && listsTag(known, etag)) {
      const { "content-length": _, ...rest } = headers(size) as Record<string, string>;
      return new Response(null, { status: 304, headers: rest });
    }
    if (head) return new Response(null, { headers: headers(size) });
    const range = parseRange(wanted, size);
    if (range === "unsatisfiable")
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}`, "accept-ranges": "bytes", "cache-control": "no-store" } });
    if (range) {
      const part = await storage().get(key, range);
      if (!part) return notFound();
      return new Response(part.body, { status: 206, headers: { ...headers(part.size), "content-range": `bytes ${range.start}-${range.end}/${size}` } });
    }
  }
  const file = await storage().get(key);
  return file ? new Response(file.body, { headers: headers(file.size) }) : notFound();
}

/**
 * `GET /api/media/<org>/<asset>.<ext>`: public, immutable (a new upload is a new id).
 * `?w=<n>` on a raster image returns a resized copy no wider than the snapped width, cached under `variants/`.
 */
export async function serveMedia(segments: string[], request?: Request): Promise<Response> {
  const parsed = mediaKeyFromPath(segments.join("/"));
  if (!parsed) return new Response("Not found", { status: 404 });
  try {
    const w = request ? new URL(request.url).searchParams.get("w") : null;
    const width = w && /^\d{1,6}$/.test(w) ? snapWidth(Number(w)) : null;
    const resizable = width !== null && (RASTER_EXTS as readonly string[]).includes(parsed.ext);
    if (resizable) {
      const org = parsed.key.split("/")[1]!;
      const variant = await serveVariant(org, parsed.assetId, parsed.key, parsed.ext, width, request?.headers.get("accept") ?? "").catch((e) => {
        if (e instanceof StorageNotConfigured) throw e;
        warnOnce(parsed.key, "[media] variant failed, serving the original", e);
        return null;
      });
      if (variant) return variant;
    }
    return await serveOriginal(parsed.key, parsed.ext, parsed.assetId, request, resizable ? { vary: "Accept" } : {});
  } catch (e) {
    if (e instanceof StorageNotConfigured) return new Response("Storage is not configured", { status: 503 });
    console.error("[media] read failed", parsed.key, e);
    return new Response("Unavailable", { status: 502 });
  }
}
