"use server";

import { createPost, createPostCategory, deletePost, listPostCategories, NotFoundError, publishPost, slugify, StudioError, unpublishPost, updatePost, ValidationError } from "@qubo/studio";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { requireSite, requireSiteFromForm } from "@/lib/admin";
import { emitEntity } from "@/lib/events";
import { localeName } from "@/lib/format";
import type { MergeSpec } from "@/lib/merge";
import { reconcile } from "@/lib/merge-server";
import { loadPostForm } from "@/lib/posts";

type T = Awaited<ReturnType<typeof getTranslations<"blog">>>;

const json = (raw: unknown): unknown => {
  try {
    return JSON.parse(String(raw));
  } catch {
    return null;
  }
};

const schema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z.string().trim().max(120),
  locale: z.string().min(2).max(20),
  excerpt: z.string().trim().max(500),
  bodyHtml: z.string().max(500_000),
  coverAssetId: z.union([z.literal(""), z.guid()]),
  gallery: z.array(z.object({ assetId: z.guid(), alt: z.string().max(300).optional() })).max(100),
  categoryIds: z.array(z.guid()).max(100),
  tags: z.array(z.string().trim().min(1).max(40)).max(50),
  metaTitle: z.string().trim().max(120),
  metaDescription: z.string().trim().max(320),
});

async function mergeSpec(siteId: string, t: T): Promise<MergeSpec> {
  const [categories, uiLocale] = await Promise.all([listPostCategories(siteId), getLocale()]);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const plain = (v: unknown) => String(v || t("merge.empty"));
  const list = (items: string[]) => items.join(", ") || t("merge.none");
  return {
    title: { label: t("editor.fields.title"), format: plain },
    slug: { label: t("editor.fields.slug"), format: plain },
    locale: { label: t("editor.fields.language"), format: (v) => localeName(String(v), uiLocale) },
    excerpt: { label: t("editor.fields.excerpt"), format: plain },
    bodyHtml: { label: t("editor.fields.body"), format: (v) => plain(String(v).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim()) },
    coverAssetId: { label: t("editor.cards.cover"), format: (v) => (v ? t("merge.coverSet") : t("merge.none")) },
    gallery: { label: t("editor.cards.gallery"), format: (v) => t("merge.gallery", { count: (json(v) as unknown[] | null)?.length ?? 0 }) },
    categoryIds: { label: t("editor.fields.categories"), multi: true, format: (v) => list([v].flat().map((id) => names.get(id) ?? t("merge.deletedCategory"))) },
    tags: { label: t("editor.fields.tags"), format: (v) => list((json(v) as string[] | null) ?? []) },
    metaTitle: { label: t("editor.fields.metaTitle"), format: plain },
    metaDescription: { label: t("editor.fields.metaDescription"), format: plain },
  };
}

/** The services answer in English; this says the same in the admin's language. Unknown errors are rethrown. */
function problem(e: unknown, t: T, slug = ""): string {
  if (e instanceof NotFoundError) return t("errors.notFound");
  if (e instanceof ValidationError) {
    const path = e.issues[0]?.path ?? "";
    if (path === "title") return t("errors.title");
    if (path === "slug") {
      const clean = slugify(slug, 120);
      return !clean ? t("errors.slugFormat") : clean === "page" ? t("errors.slugReserved", { slug: clean }) : t("errors.slugTaken");
    }
    if (path === "locale") return t("errors.language");
    if (path === "coverAssetId" || path.startsWith("gallery")) return t("errors.image");
    if (path === "categoryIds") return t("errors.category");
    return t("errors.check");
  }
  if (e instanceof StudioError && e.code === "conflict") return t("errors.race");
  throw e;
}

const revalidate = (siteSlug: string, id: string) => {
  revalidatePath(`/${siteSlug}/blog`);
  revalidatePath(`/${siteSlug}/blog/${id}`);
};

/** Saves the editor. `intent` ("publish" or "unpublish") changes the status after the save went through. */
export async function savePost(_prev: ActionState, submitted: FormData): Promise<ActionState> {
  const t = await getTranslations("blog");
  const { site, siteId, user } = await requireSiteFromForm(submitted);
  const scope = { siteId, userId: user.id };
  const rawId = String(submitted.get("id") ?? "");
  const id = rawId === "new" ? null : rawId;
  if (id && !z.guid().safeParse(id).success) return { error: t("errors.notFound") };
  const current = id ? await loadPostForm(siteId, id) : null;
  if (id && !current) return { error: t("errors.notFound") };

  let fd = submitted;
  if (current) {
    const r = await reconcile(submitted, await mergeSpec(siteId, t), current.values, { siteId, table: "post", id: id! });
    if ("conflict" in r) return { conflict: r.conflict };
    fd = r.formData;
  }
  // Browsers post line breaks as CRLF.
  const str = (k: string) => String(fd.get(k) ?? "").replace(/\r\n?/g, "\n");
  const parsed = schema.safeParse({
    title: str("title"),
    slug: str("slug"),
    locale: str("locale") || site.locale,
    excerpt: str("excerpt"),
    bodyHtml: str("bodyHtml"),
    coverAssetId: str("coverAssetId"),
    gallery: json(str("gallery")) ?? [],
    categoryIds: fd.getAll("categoryIds").map(String),
    tags: json(str("tags")) ?? [],
    metaTitle: str("metaTitle"),
    metaDescription: str("metaDescription"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "title" ? t("errors.title") : t("errors.check") };

  let savedId: string;
  try {
    const saved = current ? await updatePost(scope, current.post.id, parsed.data, { baseUpdatedAt: current.post.updatedAt }) : await createPost(scope, parsed.data);
    savedId = saved.id;
    const intent = submitted.get("intent");
    if (intent === "publish" && saved.status !== "PUBLISHED") await publishPost(scope, savedId);
    if (intent === "unpublish" && saved.status === "PUBLISHED") await unpublishPost(scope, savedId);
  } catch (e) {
    return { error: problem(e, t, parsed.data.slug) };
  }
  await emitEntity(siteId, "post", savedId, current ? "updated" : "created");
  revalidate(site.slug, savedId);
  if (!current) redirect(`/${site.slug}/blog/${savedId}`);
  return { ok: true, at: Date.now() };
}

export async function removePost(form: FormData) {
  const { site, siteId, user } = await requireSiteFromForm(form);
  const id = z.guid().parse(String(form.get("id") ?? ""));
  try {
    await deletePost({ siteId, userId: user.id }, id);
    await emitEntity(siteId, "post", id, "deleted");
  } catch (e) {
    // Already deleted by someone else: the list is still the right place to land.
    if (!(e instanceof NotFoundError)) throw e;
  }
  revalidatePath(`/${site.slug}/blog`);
  redirect(`/${site.slug}/blog`);
}

export async function addPostCategory(input: { site: string; name: string }): Promise<{ category: { id: string; name: string } } | { error: string }> {
  const { siteId, user } = await requireSite(input.site);
  const t = await getTranslations("blog.errors");
  const name = z.string().trim().max(80).safeParse(input.name);
  if (!name.success || !slugify(name.data)) return { error: t("categoryName") };
  try {
    const { id, name: saved } = await createPostCategory({ siteId, userId: user.id }, { name: name.data });
    return { category: { id, name: saved } };
  } catch (e) {
    if (e instanceof ValidationError) return { error: t("categoryTaken") };
    throw e;
  }
}
