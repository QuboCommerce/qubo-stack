import { createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { AwsClient } from "aws4fetch";
import { imageSize } from "image-size";

export * from "./index";
import { FILE_TYPES, mediaKeyFromPath, RASTER_EXTS, serveHeaders, snapWidth, variantKey, type VariantFormat } from "./index";

export type StoredFile = { body: ReadableStream<Uint8Array>; size: number };

export interface StorageDriver {
  readonly name: "disk" | "s3";
  put(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  get(key: string): Promise<StoredFile | null>;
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
    async get(key) {
      const p = path(key);
      const s = await stat(p).catch(() => null);
      if (!s?.isFile()) return null;
      return { body: Readable.toWeb(createReadStream(p)) as unknown as ReadableStream<Uint8Array>, size: s.size };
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
    async get(key) {
      const res = await aws.fetch(url(key));
      if (res.status === 404) return null;
      if (!res.ok || !res.body) throw new Error(`Storage GET ${res.status}`);
      return { body: res.body, size: Number(res.headers.get("content-length") ?? 0) };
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

/** Resizes the original into `target` and stores it; null when it can't (no sharp, too big, undecodable). */
async function makeVariant(source: string, target: string, width: number, fmt: VariantFormat): Promise<Uint8Array<ArrayBuffer> | null> {
  const sharp = await loadSharp();
  if (!sharp) return null;
  const file = await storage().get(source);
  if (!file) return null;
  if (file.size > MAX_RESIZE_BYTES) {
    await file.body.cancel().catch(() => {});
    warnOnce(source, "[media] too large to resize, serving the original");
    return null;
  }
  const input = new Uint8Array(await new Response(file.body).arrayBuffer());
  if (input.byteLength > MAX_RESIZE_BYTES) return null;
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
    const file = await storage().get(parsed.key);
    if (!file) return new Response("Not found", { status: 404 });
    const headers: Record<string, string> = serveHeaders(FILE_TYPES[parsed.ext]!.mime, file.size, { immutable: true });
    if (resizable) headers.vary = "Accept";
    return new Response(file.body, { headers });
  } catch (e) {
    if (e instanceof StorageNotConfigured) return new Response("Storage is not configured", { status: 503 });
    console.error("[media] read failed", parsed.key, e);
    return new Response("Unavailable", { status: 502 });
  }
}
