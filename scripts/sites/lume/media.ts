import { readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { uploadFonts, type LibraryFont } from "@qubo/storage/fonts";
import { uploadAsset } from "@qubo/storage/media";
import { CONTENT, FONTS, VIDEO, readJson, type LivePage } from "./content";

type AssetEntry = { kind: "font" | "svg" | "icon" | "image" | "video" | "poster"; root: string; file: string; url: string | null; width: number | null; height: number | null };
type AssetFile = { roots: Record<string, string>; assets: AssetEntry[] };

/** The shape every image and video field stores. */
export type Media = { assetId: string; url: string; alt: string; width?: number; height?: number };

export type MediaKit = {
  /** By live URL, live path (`/images/x.jpg`), path inside the content or video folder (`art/x.svg`, `promo-hero.webm`). */
  get: (key: string) => Media;
  fonts: LibraryFont[];
  bytes: number;
  added: number;
};

/** Some live files carry the wrong extension, which the upload refuses. */
function realName(file: string, bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.subarray(0, 12));
  const ext = head.startsWith("\x89PNG") ? "png" : head.startsWith("\xff\xd8") ? "jpg" : head.startsWith("RIFF") && head.endsWith("WEBP") ? "webp" : null;
  return ext ? basename(file).replace(/\.[^.]+$/, `.${ext}`) : basename(file);
}

async function altTexts() {
  const alts = new Map<string, string>();
  for (const file of await readdir(join(CONTENT, "pages"))) {
    const page = await readJson<LivePage>(`pages/${file}`);
    for (const { src, alt } of page.sections.flatMap((s) => s.images ?? [])) if (alt && !alts.has(src)) alts.set(src, alt);
  }
  return alts;
}

/** Uploads everything the live site uses. Files already in the library are found by content and reused. */
export async function importMedia(scope: { orgId: string; siteId: string; userId: string }): Promise<MediaKit> {
  const { roots, assets } = await readJson<AssetFile>("assets.json");
  const alts = await altTexts();
  const media = new Map<string, Media>();
  let bytes = 0;
  let added = 0;

  const add = async (file: string, keys: (string | null)[], alt = "", size?: Pick<AssetEntry, "width" | "height">) => {
    const data = new Uint8Array(await Bun.file(file).arrayBuffer());
    const res = await uploadAsset({ ...scope, filename: realName(file, data), bytes: data, alt });
    if (!res.ok) throw new Error(`${file}: ${res.error}`);
    bytes += data.byteLength;
    if (!res.duplicate) added++;
    // A server without ffmpeg cannot measure a video, so the listed size fills in.
    const width = res.item.width ?? size?.width;
    const height = res.item.height ?? size?.height;
    const item: Media = { assetId: res.item.id, url: res.item.url, alt, ...(width && height ? { width, height } : {}) };
    for (const key of keys) if (key) media.set(key, item);
  };

  for (const a of assets) {
    // The PNG icons cover the .ico, and every size is made from them. MOV sources are not served live.
    if (a.kind === "font" || /\.(ico|mov)$/i.test(a.file)) continue;
    const path = a.file.replace(/^public/, "");
    await add(join(roots[a.root] ?? CONTENT, a.file), [path, a.url], alts.get(path), a);
  }
  for (const file of await readdir(VIDEO)) await add(join(VIDEO, file), [file]);

  const fontPaths = [
    ...assets.filter((a) => a.kind === "font").map((a) => join(roots[a.root] ?? CONTENT, a.file)),
    ...(await readdir(FONTS)).filter((f) => f.endsWith(".woff2")).map((f) => join(FONTS, f)),
  ];
  const files = await Promise.all(fontPaths.map(async (f) => ({ filename: basename(f), bytes: new Uint8Array(await Bun.file(f).arrayBuffer()) })));
  const { fonts, problems } = await uploadFonts({ orgId: scope.orgId, userId: scope.userId, files });
  if (problems.length) throw new Error(`fonts: ${JSON.stringify(problems)}`);
  bytes += files.reduce((n, f) => n + f.bytes.byteLength, 0);

  return {
    get: (key) => {
      const m = media.get(key);
      if (!m) throw new Error(`No uploaded file for "${key}"`);
      return m;
    },
    fonts,
    bytes,
    added,
  };
}
