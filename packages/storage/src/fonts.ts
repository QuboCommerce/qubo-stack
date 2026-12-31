import { db } from "@qubo/db/client";
import { asset, font } from "@qubo/db/schema";
import { and, asc, eq, inArray } from "drizzle-orm";
import { readFont, type FontFacts } from "./font-file";
import { extOf, mediaUrl, type FileProblem } from "./index";
import { uploadAsset } from "./media";

/** Font library: families an organisation uploaded, for the themes of all its sites. */

const FORMATS = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype" } as const;
type FontFormat = (typeof FORMATS)[keyof typeof FORMATS];
type StoredFile = { assetId: string; weight: number | string; style: "normal" | "italic" };

export type LibraryFont = { family: string; fallback: string; files: (StoredFile & { src: string; format: FontFormat })[] };

const weightOf = (f: StoredFile) => parseInt(String(f.weight), 10);
const sameCut = (a: StoredFile, b: StoredFile) => String(a.weight) === String(b.weight) && a.style === b.style;

/** Uploaded families whose files still exist, by name. */
export async function listFonts(orgId: string): Promise<LibraryFont[]> {
  const rows = await db.select().from(font).where(and(eq(font.organizationId, orgId), eq(font.source, "upload"))).orderBy(asc(font.family));
  const ids = rows.flatMap((r) => (r.files as StoredFile[]).map((f) => f.assetId));
  const assets = ids.length ? await db.select({ id: asset.id, key: asset.key, orgId: asset.organizationId }).from(asset).where(inArray(asset.id, ids)) : [];
  const by = new Map(assets.map((a) => [a.id, a]));
  return rows.flatMap((r) => {
    const files = (r.files as StoredFile[]).flatMap((f) => {
      const a = by.get(f.assetId);
      const format = a && FORMATS[extOf(a.key) as keyof typeof FORMATS];
      return a && format ? [{ ...f, src: mediaUrl(a.orgId, a.id, extOf(a.key)), format }] : [];
    });
    return files.length ? [{ family: r.family, fallback: r.fallback, files }] : [];
  });
}

/** Adds files to their family; the same weight and style again replaces the earlier file. */
async function addToFamily(orgId: string, facts: FontFacts, file: StoredFile) {
  await db.transaction(async (tx) => {
    await tx.insert(font).values({ organizationId: orgId, family: facts.family, source: "upload", fallback: facts.fallback }).onConflictDoNothing();
    const where = and(eq(font.organizationId, orgId), eq(font.family, facts.family));
    const [row] = await tx.select({ files: font.files }).from(font).where(where).for("update");
    const files = [...((row?.files as StoredFile[] | undefined) ?? []).filter((f) => !sameCut(f, file)), file];
    files.sort((a, b) => weightOf(a) - weightOf(b) || b.style.localeCompare(a.style));
    await tx.update(font).set({ files, source: "upload" }).where(where);
  });
}

/** Files are shared by the organisation's sites. Returns every family the upload touched, complete. */
export async function uploadFonts(input: { orgId: string; userId: string; files: { filename: string; bytes: Uint8Array }[] }) {
  const problems: { filename: string; problem: FileProblem }[] = [];
  const touched = new Set<string>();
  for (const { filename, bytes } of input.files) {
    const res = await uploadAsset({ orgId: input.orgId, siteId: null, userId: input.userId, filename, bytes, profile: "fonts" });
    if (!res.ok) {
      problems.push({ filename, problem: res.problem });
      continue;
    }
    const facts = readFont(bytes, filename);
    await addToFamily(input.orgId, facts, { assetId: res.item.id, weight: facts.weight, style: facts.style });
    touched.add(facts.family);
  }
  return { fonts: touched.size ? (await listFonts(input.orgId)).filter((f) => touched.has(f.family)) : [], problems };
}
