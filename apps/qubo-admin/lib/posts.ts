import "server-only";
import { db } from "@qubo/db/client";
import { post, type PostGalleryItem } from "@qubo/db/schema";
import { getPost, type PostDetail } from "@qubo/studio";
import { and, count, eq, sql } from "drizzle-orm";
import type { FormValues } from "@/lib/merge";

const galleryJson = (items: PostGalleryItem[]) => JSON.stringify(items.map(({ assetId, alt }) => ({ assetId, ...(alt ? { alt } : {}) })));

/** The post editor's form values; the base of a three-way merge. */
export function postValues(p: PostDetail, gallery: PostGalleryItem[]): FormValues {
  return {
    title: p.title,
    slug: p.slug,
    locale: p.locale,
    excerpt: p.excerpt ?? "",
    bodyHtml: p.bodyHtml ?? "",
    coverAssetId: p.cover?.assetId ?? "",
    gallery: galleryJson(gallery),
    categoryIds: p.categories.map((c) => c.id).sort(),
    tags: JSON.stringify(p.tags),
    metaTitle: p.metaTitle ?? "",
    metaDescription: p.metaDescription ?? "",
  };
}

/** A post with its form values, or null. Alt texts are the ones set on the post, not those inherited from the library. */
export async function loadPostForm(siteId: string, id: string) {
  const [row] = await db.select({ gallery: post.gallery }).from(post).where(and(eq(post.id, id), eq(post.siteId, siteId)));
  if (!row) return null;
  const detail = await getPost({ siteId }, id);
  // Pictures deleted from the library are dropped, or the next save would be refused.
  const known = new Set(detail.gallery.map((g) => g.assetId));
  return { post: detail, values: postValues(detail, row.gallery.filter((g) => known.has(g.assetId))) };
}

export async function postCounts(siteId: string) {
  const rows = await db.select({ status: post.status, n: count() }).from(post).where(eq(post.siteId, siteId)).groupBy(post.status);
  const of = (s: string) => rows.find((r) => r.status === s)?.n ?? 0;
  return { published: of("PUBLISHED"), draft: of("DRAFT") };
}

/** Tags already used on the site, as suggestions. */
export async function postTags(siteId: string) {
  const rows = await db.execute<{ tag: string }>(sql`select distinct unnest(tags) as tag from post where site_id = ${siteId} order by tag limit 200`);
  return rows.map((r) => r.tag);
}
