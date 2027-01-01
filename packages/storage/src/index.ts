/** Pure storage rules: what may be uploaded, how it's named. No I/O here. */

export type FileKind = "image" | "video" | "document";
type TypeRule = { mime: string; kind: FileKind; sniff: (b: Uint8Array) => boolean };

const ascii = (b: Uint8Array, at: number, s: string) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
const textLike = (b: Uint8Array) => !b.subarray(0, 4096).includes(0);
const isSvg = (b: Uint8Array) => {
  const head = new TextDecoder().decode(b.subarray(0, 2048)).replace(/^\uFEFF/, "").trimStart().toLowerCase();
  return (head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<!--")) && head.includes("<svg");
};
const isJson = (b: Uint8Array) => {
  try {
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b));
    return true;
  } catch {
    return false;
  }
};
/** Older QuickTime files have no `ftyp` box and open on one of the others. */
const isMov = (b: Uint8Array) => ["ftyp", "moov", "mdat", "wide", "free", "skip"].some((box) => ascii(b, 4, box));
const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/** Extension → rule. Content is sniffed, so a renamed file can't pass as another type. */
export const FILE_TYPES: Record<string, TypeRule> = {
  jpg: { mime: "image/jpeg", kind: "image", sniff: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { mime: "image/png", kind: "image", sniff: (b) => b[0] === 0x89 && ascii(b, 1, "PNG") },
  gif: { mime: "image/gif", kind: "image", sniff: (b) => ascii(b, 0, "GIF8") },
  webp: { mime: "image/webp", kind: "image", sniff: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP") },
  avif: { mime: "image/avif", kind: "image", sniff: (b) => ascii(b, 4, "ftypavi") },
  svg: { mime: "image/svg+xml", kind: "image", sniff: isSvg },
  /** Browser tab icons. Never resized: it holds its own sizes. */
  ico: { mime: "image/x-icon", kind: "image", sniff: (b) => b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 },
  mp4: { mime: "video/mp4", kind: "video", sniff: (b) => ascii(b, 4, "ftyp") },
  mov: { mime: "video/quicktime", kind: "video", sniff: isMov },
  webm: { mime: "video/webm", kind: "video", sniff: (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  pdf: { mime: "application/pdf", kind: "document", sniff: (b) => ascii(b, 0, "%PDF") },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "document", sniff: isZip },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "document", sniff: isZip },
  txt: { mime: "text/plain; charset=utf-8", kind: "document", sniff: textLike },
  csv: { mime: "text/csv; charset=utf-8", kind: "document", sniff: textLike },
  md: { mime: "text/markdown; charset=utf-8", kind: "document", sniff: textLike },
  json: { mime: "application/json; charset=utf-8", kind: "document", sniff: isJson },
  ttf: { mime: "font/ttf", kind: "document", sniff: (b) => (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) || ascii(b, 0, "true") },
  otf: { mime: "font/otf", kind: "document", sniff: (b) => ascii(b, 0, "OTTO") },
  woff: { mime: "font/woff", kind: "document", sniff: (b) => ascii(b, 0, "wOFF") },
  woff2: { mime: "font/woff2", kind: "document", sniff: (b) => ascii(b, 0, "wOF2") },
};
const ALIASES: Record<string, string> = { jpeg: "jpg", jpe: "jpg" };

/** Biggest video the media library takes. The admin's `proxyClientMaxBodySize` (next.config.ts) must stay above it. */
export const MAX_VIDEO_BYTES = 200e6;
/** Bigger videos are accepted with a warning: they are heavy on mobile data. */
export const WARN_VIDEO_BYTES = 25e6;
const MAX_IMAGE_BYTES = 20e6;
const MAX_DOCUMENT_BYTES = 20e6;

/** Where a file is going decides what it may be. */
export const UPLOAD_PROFILES = {
  /** Site media library: images, short videos and plain documents, public. Office files stay out until they have a story. */
  media: { types: ["jpg", "png", "gif", "webp", "avif", "svg", "ico", "mp4", "webm", "mov", "pdf", "txt", "md", "csv", "json"], maxBytes: { image: MAX_IMAGE_BYTES, video: MAX_VIDEO_BYTES, document: MAX_DOCUMENT_BYTES } },
  /** Font files for the theme, public: a page loads them by URL. */
  fonts: { types: ["woff2", "woff", "ttf", "otf"], maxBytes: { image: 0, video: 0, document: 5e6 } },
  /** Files a visitor sends in chat: small, private, temporary. */
  chat: { types: ["jpg", "png", "gif", "webp", "pdf"], maxBytes: { image: 10e6, video: 0, document: 10e6 } },
  /** Files that arrive with e-mail or a form: private. */
  inbox: { types: ["jpg", "png", "gif", "webp", "avif", "pdf", "docx", "xlsx", "txt", "csv", "mp4"], maxBytes: { image: MAX_IMAGE_BYTES, video: 40e6, document: MAX_DOCUMENT_BYTES } },
} as const satisfies Record<string, { types: string[]; maxBytes: Record<FileKind, number> }>;
export type UploadProfile = keyof typeof UPLOAD_PROFILES;

export const CHAT_ATTACHMENTS = {
  /** Files per chat message. */
  perMessage: 3,
  /** Visitor uploads are deleted after this unless staff keep them. */
  ttlMs: 30 * 86_400_000,
} as const;

export const extOf = (filename: string) => {
  const ext = filename.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "";
  return ALIASES[ext] ?? ext;
};

export type CheckedFile = { ext: string; mime: string; kind: FileKind };
export type FileProblem = "type" | "content" | "size" | "empty";

/** Size limit for a file by its name, in bytes; 0 for a type the profile doesn't take. */
export function maxBytesFor(profile: UploadProfile, filename: string): number {
  const ext = extOf(filename);
  const p = UPLOAD_PROFILES[profile];
  return (p.types as readonly string[]).includes(ext) ? p.maxBytes[FILE_TYPES[ext]!.kind] : 0;
}
/** True when a file of a supported type is over its limit; needs no bytes, so a browser can ask before uploading. */
export function exceedsLimit(profile: UploadProfile, filename: string, size: number): boolean {
  const max = maxBytesFor(profile, filename);
  return max > 0 && size > max;
}
export const isLargeVideo = (kind: FileKind, size: number) => kind === "video" && size > WARN_VIDEO_BYTES;
/** Limits are decimal megabytes, so messages count the same way. */
export const toMb = (bytes: number) => Math.round(bytes / 1e6);

/** Validates name + bytes against a profile. */
export function checkFile(profile: UploadProfile, filename: string, bytes: Uint8Array): { ok: true; file: CheckedFile } | { ok: false; problem: FileProblem } {
  const p = UPLOAD_PROFILES[profile];
  const ext = extOf(filename);
  const rule = FILE_TYPES[ext];
  if (!rule || !(p.types as readonly string[]).includes(ext)) return { ok: false, problem: "type" };
  if (!bytes.byteLength) return { ok: false, problem: "empty" };
  if (exceedsLimit(profile, filename, bytes.byteLength)) return { ok: false, problem: "size" };
  if (!rule.sniff(bytes)) return { ok: false, problem: "content" };
  return { ok: true, file: { ext, mime: rule.mime, kind: rule.kind } };
}

export const problemMessage = (problem: FileProblem, filename: string, profile: UploadProfile) =>
  ({
    type: `${filename}: this file type isn't supported here (${UPLOAD_PROFILES[profile].types.join(", ")}).`,
    content: `${filename}: the file doesn't match its extension.`,
    size: `${filename}: too large (max ${toMb(maxBytesFor(profile, filename))} MB).`,
    empty: `${filename}: the file is empty.`,
  })[problem];

/** Keeps a readable, safe filename for display and downloads. */
export function cleanFilename(name: string): string {
  const base = name.replace(/^.*[\\/]/, "").normalize("NFC").replace(/[\u0000-\u001f\u007f"<>|:*?\\/]+/g, "").replace(/\s+/g, " ").trim();
  return (base || "file").slice(-120);
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Library files: `media/<orgId>/<assetId>.<ext>`, served publicly at `/api/media/<orgId>/<assetId>.<ext>`. */
export const mediaKey = (orgId: string, assetId: string, ext: string) => `media/${orgId}/${assetId}.${ext}`;
export const mediaUrl = (orgId: string, assetId: string, ext: string) => `/api/media/${orgId}/${assetId}.${ext}`;
const MEDIA_PATH = new RegExp(`^(${UUID})/(${UUID})\\.([a-z0-9]{2,5})$`);
/** `/api/media/…` path segments → storage key, or null for anything that isn't a library file. */
export function mediaKeyFromPath(path: string): { key: string; ext: string; assetId: string } | null {
  const m = path.toLowerCase().match(MEDIA_PATH);
  if (!m || !FILE_TYPES[m[3]!]) return null;
  return { key: `media/${m[1]}/${m[2]}.${m[3]}`, ext: m[3]!, assetId: m[2]! };
}

/** Library asset id in a media URL (relative or absolute), or null for anything else. */
export function assetIdFromUrl(url: string): string | null {
  const i = url.indexOf("/api/media/");
  return i < 0 ? null : (mediaKeyFromPath(url.slice(i + 11).split(/[?#]/)[0]!)?.assetId ?? null);
}

// ------------------------------------------------------------- variants ---

/** Widths a resized image can be asked for; `?w=` snaps up to one of these so the cache stays small. */
export const VARIANT_WIDTHS = [160, 320, 480, 640, 800, 1080, 1440, 1920] as const;
export type VariantWidth = (typeof VARIANT_WIDTHS)[number];
/** Formats a variant is stored as. AVIF is left out: too slow to encode on a small server. */
export const VARIANT_FORMATS = ["webp", "jpg", "png"] as const;
export type VariantFormat = (typeof VARIANT_FORMATS)[number];
/** Source types that can be resized. SVG, GIF, video and documents are always served as they are. */
export const RASTER_EXTS = ["jpg", "jpeg", "png", "webp", "avif"] as const;

/** Smallest variant width at least `n` wide (capped at the largest), or null when `n` isn't a positive number. */
export function snapWidth(n: number): VariantWidth | null {
  if (!Number.isFinite(n) || n <= 0) return null;
  return VARIANT_WIDTHS.find((w) => w >= n) ?? VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1]!;
}

/** Cached resized copy: `variants/<orgId>/<assetId>/<width>.<fmt>`. */
export const variantKey = (orgId: string, assetId: string, width: number, fmt: VariantFormat) => `variants/${orgId}/${assetId}/${width}.${fmt}`;

/** The square PNGs an installed site needs. `maskable` survives being cut to a circle; `apple` never has see-through parts. */
export const APP_ICONS = {
  "icon-192": { size: 192, purpose: "any" },
  "icon-512": { size: 512, purpose: "any" },
  "maskable-512": { size: 512, purpose: "maskable" },
  "apple-180": { size: 180, purpose: "apple" },
} as const;
export type AppIconName = keyof typeof APP_ICONS;
export const isAppIconName = (name: string): name is AppIconName => Object.hasOwn(APP_ICONS, name);

/** The library file behind an image URL (relative or absolute), when an app icon can be drawn from it. */
export function appIconSource(url: string | null | undefined): { key: string; org: string; assetId: string } | null {
  const i = url?.indexOf("/api/media/") ?? -1;
  const file = i < 0 ? null : mediaKeyFromPath(url!.slice(i + 11).split(/[?#]/)[0]!);
  if (!file || !(file.ext === "svg" || (RASTER_EXTS as readonly string[]).includes(file.ext))) return null;
  return { key: file.key, org: file.key.split("/")[1]!, assetId: file.assetId };
}

/** Cached icon: `variants/<orgId>/<assetId>/app-<name>.png`, with the background in the name when it shows. */
export const appIconKey = (orgId: string, assetId: string, name: AppIconName, background: string) =>
  `variants/${orgId}/${assetId}/app-${name}${APP_ICONS[name].purpose === "any" ? "" : `-${background.replace("#", "").toLowerCase()}`}.png`;

const MEDIA_RASTER_URL = new RegExp(`^(?:[a-z][a-z0-9+.-]*:)?(?://[^/?#]*)?/api/media/${UUID}/${UUID}\\.(?:${RASTER_EXTS.join("|")})$`, "i");
/** A library image URL (relative or absolute) asking for the variant that covers `width`, or null for anything that can't be resized. */
export function mediaVariantUrl(url: string, width: number): string | null {
  const w = snapWidth(width);
  if (!w) return null;
  const hashAt = url.indexOf("#");
  const hash = hashAt < 0 ? "" : url.slice(hashAt);
  const rest = hashAt < 0 ? url : url.slice(0, hashAt);
  const queryAt = rest.indexOf("?");
  const path = queryAt < 0 ? rest : rest.slice(0, queryAt);
  if (!MEDIA_RASTER_URL.test(path)) return null;
  const query = new URLSearchParams(queryAt < 0 ? "" : rest.slice(queryAt + 1));
  query.set("w", String(w));
  return `${path}?${query}${hash}`;
}

/** Private inbox files: never public, read through a signed short-lived URL. */
export const inboxKey = (siteId: string, conversationId: string, fileId: string, ext: string) => `inbox/${siteId}/${conversationId}/${fileId}.${ext}`;

/** Headers every served file gets; SVG and documents can't run scripts in our origin. */
export function serveHeaders(mime: string, size: number, opts: { immutable: boolean; download?: string }): Record<string, string> {
  const h: Record<string, string> = {
    "content-type": mime,
    "content-length": String(size),
    "cache-control": opts.immutable ? "public, max-age=31536000, immutable" : "private, max-age=300",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; media-src 'self'; sandbox",
  };
  if (opts.download) h["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(opts.download)}`;
  return h;
}

export type ByteRange = { start: number; end: number };
/**
 * A `Range` header against a file of `size` bytes, `end` inclusive. Null means
 * "send the whole file": no header, not bytes, malformed, or several ranges.
 */
export function parseRange(header: string | null, size: number): ByteRange | "unsatisfiable" | null {
  const m = header?.trim().match(/^bytes=\s*(\d*)\s*-\s*(\d*)$/i);
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) {
    const length = Math.min(Number(m[2]), size);
    return length ? { start: size - length, end: size - 1 } : "unsatisfiable";
  }
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : Infinity;
  if (end < start) return null;
  return start < size ? { start, end: Math.min(end, size - 1) } : "unsatisfiable";
}

export const formatBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`;
