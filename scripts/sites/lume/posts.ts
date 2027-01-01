import { createPost, createPostCategory, getPost, listPostCategories, listPosts, publishPost, updatePost, type PostInput, type Scope } from "@qubo/studio";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { CONTENT, readJson } from "./content";
import { paragraph } from "./copy";
import type { MediaKit } from "./media";

type LivePost = { slug: string; title: string; excerpt: string; publishedAt: string; category: string; tags?: string[]; images: string[]; html: string };

/** Writes a post only when something differs, so a rerun leaves the dates of the last change alone. Returns how many it wrote. */
export async function writePosts(scope: Scope, kit: MediaKit): Promise<number> {
  const files = (await readdir(join(CONTENT, "blog"))).filter((f) => f.endsWith(".json"));
  const categories = await listPostCategories(scope.siteId);
  const { posts: existing } = await listPosts(scope.siteId, { status: ["DRAFT", "PUBLISHED"], limit: 50 });
  let written = 0;
  for (const file of files) {
    const live = await readJson<LivePost>(`blog/${file}`);
    let category = categories.find((c) => c.name === live.category);
    if (!category) categories.push((category = await createPostCategory(scope, { name: live.category })));
    const [cover, ...gallery] = live.images.map((src) => kit.get(src).assetId);
    // The live page opens the text with the excerpt; the post template styles the first paragraph as the lead.
    const input = {
      title: live.title,
      slug: live.slug,
      excerpt: live.excerpt,
      bodyHtml: `${paragraph(live.excerpt)}\n${live.html}`,
      coverAssetId: cover,
      gallery: gallery.map((assetId) => ({ assetId })),
      categoryIds: [category.id],
      tags: live.tags ?? [],
      metaDescription: live.excerpt,
    } satisfies PostInput;
    const publishedAt = new Date(live.publishedAt);

    const found = existing.find((p) => p.slug === live.slug);
    const id = found?.id ?? (await createPost(scope, input)).id;
    if (found) {
      const now = await getPost(scope, id);
      const held = [now.title, now.excerpt, now.bodyHtml, now.cover?.assetId, now.gallery.map((g) => g.assetId), now.categories.map((c) => c.id), now.tags, now.metaDescription];
      const next = [input.title, input.excerpt, input.bodyHtml, input.coverAssetId, gallery, input.categoryIds, input.tags, input.metaDescription];
      const same = JSON.stringify(held) === JSON.stringify(next);
      if (same && now.status === "PUBLISHED" && now.publishedAt?.getTime() === publishedAt.getTime()) continue;
      if (!same) await updatePost(scope, id, input);
    }
    await publishPost(scope, id, { publishedAt });
    written++;
  }
  return written;
}
