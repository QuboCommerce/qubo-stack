import { asset, blogCategory, post, postCategory, site, siteLocale, type PostGalleryItem } from "@qubo/db/schema";
import { extOf, mediaUrl } from "@qubo/storage";
import { and, asc, count, desc, eq, inArray, like, ne, sql } from "drizzle-orm";
import { db, type Executor, type Scope, type Tx } from "./db";
import { NotFoundError, StudioError, ValidationError } from "./errors";
import { readingMinutes, sanitizePostBody } from "./post-body";
import { slugify, uniqueSlug } from "./provision";
import { notifyRevalidate } from "./revalidate";

/**
 * Blog posts. A post is one row in one language, with no separate draft copy:
 * saving a published post changes the live page. Every write that changes what
 * visitors see tells the storefront to drop its cache.
 */

export type PostStatus = (typeof post.$inferSelect)["status"];

export type PostImage = { assetId: string | null; url: string; width: number | null; height: number | null; alt: string };
export type PostCategoryRef = { id: string; name: string; slug: string };

/** What a card shows. */
export type PostSummary = {
  id: string;
  slug: string;
  locale: string;
  title: string;
  excerpt: string | null;
  status: PostStatus;
  cover: PostImage | null;
  categories: PostCategoryRef[];
  tags: string[];
  readingMinutes: number | null;
  publishedAt: Date | null;
  updatedAt: Date;
};

export type PostDetail = PostSummary & {
  bodyHtml: string | null;
  gallery: PostImage[];
  metaTitle: string | null;
  metaDescription: string | null;
};

export type PostInput = {
  title: string;
  /** Empty or missing = made from the title, with a number added when taken. */
  slug?: string | null;
  /** One of the site's languages; defaults to its primary one. */
  locale?: string;
  excerpt?: string | null;
  bodyHtml?: string | null;
  coverAssetId?: string | null;
  gallery?: PostGalleryItem[];
  /** Replaces the post's categories. */
  categoryIds?: string[];
  tags?: string[];
  metaTitle?: string | null;
  metaDescription?: string | null;
};

export const postTag = (postId: string) => `post:${postId}`;

const SLUG_MAX = 120;
/** `/blog/page/2` is the second page of the list. */
const RESERVED_SLUGS = ["page"];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const invalid = (path: string, message: string) => new ValidationError([{ path, message }]);
const text = (v: string | null | undefined) => v?.trim() || null;
const toSlug = (raw: string) => slugify(raw, SLUG_MAX).replace(/-+$/, "");

function cleanTags(tags: string[]) {
  const byKey = new Map<string, string>();
  for (const raw of tags) {
    const tag = raw.normalize("NFC").trim().replace(/\s+/g, " ");
    if (tag && !byKey.has(tag.toLowerCase())) byKey.set(tag.toLowerCase(), tag);
  }
  return [...byKey.values()];
}

type SiteRow = { id: string; slug: string; locale: string; organizationId: string };

async function loadSite(ex: Executor, siteId: string): Promise<SiteRow> {
  const [row] = await ex
    .select({ id: site.id, slug: site.slug, locale: site.locale, organizationId: site.organizationId })
    .from(site)
    .where(eq(site.id, siteId));
  if (!row) throw new NotFoundError("Site");
  return row;
}

async function lockPost(tx: Tx, scope: Scope, id: string) {
  const [row] = await tx
    .select()
    .from(post)
    .where(and(eq(post.id, id), eq(post.siteId, scope.siteId)))
    .for("update");
  if (!row) throw new NotFoundError("Post");
  return row;
}

// --------------------------------------------------------------- writing ---

async function assertLocale(tx: Tx, s: SiteRow, locale: string) {
  if (locale === s.locale) return;
  const [known] = await tx
    .select({ id: siteLocale.id })
    .from(siteLocale)
    .where(and(eq(siteLocale.siteId, s.id), eq(siteLocale.locale, locale)));
  if (!known) throw invalid("locale", `This site has no language "${locale}".`);
}

async function resolveSlug(tx: Tx, input: { siteId: string; locale: string; slug?: string | null; title: string; postId?: string }) {
  const wanted = input.slug?.trim();
  const base = toSlug(wanted || input.title);
  if (wanted && !base) throw invalid("slug", "Use letters, numbers and dashes.");
  if (wanted && RESERVED_SLUGS.includes(base)) throw invalid("slug", `"${base}" is reserved. Choose another address.`);
  const root = base || "post";
  const rows = await tx
    .select({ slug: post.slug })
    .from(post)
    .where(
      and(
        eq(post.siteId, input.siteId),
        eq(post.locale, input.locale),
        like(post.slug, `${root}%`),
        input.postId ? ne(post.id, input.postId) : undefined,
      ),
    );
  const taken = rows.map((r) => r.slug);
  if (wanted && taken.includes(root)) throw slugTaken(root);
  return uniqueSlug(root, [...taken, ...RESERVED_SLUGS]);
}

const slugTaken = (slug: string) => invalid("slug", `"${slug}" is already used by another post.`);

/** Two saves can pick the same slug at once; the unique index decides, and the loser gets the normal message. */
async function guardSlug<T>(slug: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (e) {
    const cause = (e as { cause?: unknown }).cause ?? e;
    const { code, constraint_name } = cause as { code?: string; constraint_name?: string };
    if (code === "23505" && constraint_name === "post_site_locale_slug_idx") throw slugTaken(slug);
    throw e;
  }
}

async function assertImages(tx: Tx, orgId: string, images: { path: string; id: string }[]) {
  const ids = [...new Set(images.map((i) => i.id))].filter((id) => UUID.test(id));
  const rows = ids.length
    ? await tx
        .select({ id: asset.id })
        .from(asset)
        .where(and(inArray(asset.id, ids), eq(asset.organizationId, orgId), like(asset.mimeType, "image/%")))
    : [];
  const known = new Set(rows.map((r) => r.id));
  const bad = images.filter((i) => !known.has(i.id));
  if (bad.length) throw new ValidationError(bad.map((i) => ({ path: i.path, message: "This image is not in the media library." })));
}

async function setCategories(tx: Tx, scope: Scope, postId: string, categoryIds: string[]) {
  const ids = [...new Set(categoryIds)];
  const known = ids.every((id) => UUID.test(id))
    ? ids.length
      ? await tx
          .select({ id: blogCategory.id })
          .from(blogCategory)
          .where(and(inArray(blogCategory.id, ids), eq(blogCategory.siteId, scope.siteId)))
      : []
    : [];
  if (known.length !== ids.length) throw invalid("categoryIds", "This category does not exist.");
  await tx.delete(postCategory).where(eq(postCategory.postId, postId));
  if (ids.length) await tx.insert(postCategory).values(ids.map((blogCategoryId) => ({ postId, blogCategoryId })));
}

/** Columns for the fields present in `input`; absent fields are left alone. */
async function contentColumns(tx: Tx, s: SiteRow, input: Partial<PostInput>) {
  const set: Partial<typeof post.$inferInsert> = {};
  if (input.title !== undefined) {
    set.title = input.title.trim();
    if (!set.title) throw invalid("title", "Give the post a title.");
  }
  await assertImages(tx, s.organizationId, [
    ...(input.coverAssetId ? [{ path: "coverAssetId", id: input.coverAssetId }] : []),
    ...(input.gallery ?? []).map((g, i) => ({ path: `gallery.${i}`, id: g.assetId })),
  ]);
  if (input.coverAssetId !== undefined) set.coverAssetId = input.coverAssetId || null;
  if (input.gallery !== undefined) {
    set.gallery = input.gallery.map(({ assetId, alt }) => ({ assetId, ...(alt?.trim() ? { alt: alt.trim() } : {}) }));
  }
  if (input.bodyHtml !== undefined) {
    set.bodyHtml = sanitizePostBody(input.bodyHtml);
    set.readingMinutes = readingMinutes(set.bodyHtml);
  }
  if (input.excerpt !== undefined) set.excerpt = text(input.excerpt);
  if (input.tags !== undefined) set.tags = cleanTags(input.tags);
  if (input.metaTitle !== undefined) set.metaTitle = text(input.metaTitle);
  if (input.metaDescription !== undefined) set.metaDescription = text(input.metaDescription);
  return set;
}

/** Creates a draft. */
export async function createPost(scope: Scope, input: PostInput): Promise<PostDetail> {
  const id = await db.transaction(async (tx) => {
    const s = await loadSite(tx, scope.siteId);
    const locale = input.locale ?? s.locale;
    await assertLocale(tx, s, locale);
    const columns = await contentColumns(tx, s, input);
    const slug = await resolveSlug(tx, { siteId: s.id, locale, slug: input.slug, title: input.title });
    const [row] = await guardSlug(slug, () =>
      tx
        .insert(post)
        .values({ ...columns, title: columns.title!, siteId: s.id, locale, slug, authorId: scope.userId ?? null, updatedById: scope.userId ?? null })
        .returning({ id: post.id }),
    );
    if (input.categoryIds?.length) await setCategories(tx, scope, row!.id, input.categoryIds);
    return row!.id;
  });
  return getPost(scope, id);
}

/**
 * Saves the given fields. Pass the `updatedAt` the editor loaded as
 * `baseUpdatedAt` to refuse the save when someone else got there first.
 */
export async function updatePost(scope: Scope, id: string, input: Partial<PostInput>, opts: { baseUpdatedAt?: Date } = {}): Promise<PostDetail> {
  const { s, live } = await db.transaction(async (tx) => {
    const row = await lockPost(tx, scope, id);
    if (opts.baseUpdatedAt && opts.baseUpdatedAt.getTime() !== row.updatedAt.getTime()) {
      throw new StudioError("conflict", "This was changed somewhere else since you opened it.");
    }
    const s = await loadSite(tx, scope.siteId);
    const locale = input.locale ?? row.locale;
    if (locale !== row.locale) await assertLocale(tx, s, locale);
    const columns = await contentColumns(tx, s, input);
    const slug =
      input.slug === undefined && locale === row.locale
        ? row.slug
        : await resolveSlug(tx, { siteId: s.id, locale, slug: input.slug === undefined ? row.slug : input.slug, title: columns.title ?? row.title, postId: id });
    await guardSlug(slug, () =>
      tx
        .update(post)
        .set({ ...columns, locale, slug, updatedAt: new Date(), updatedById: scope.userId ?? null })
        .where(eq(post.id, id)),
    );
    if (input.categoryIds) await setCategories(tx, scope, id, input.categoryIds);
    return { s, live: row.status === "PUBLISHED" };
  });
  if (live) await notifyRevalidate(s.slug, [postTag(id)]);
  return getPost(scope, id);
}

async function setStatus(scope: Scope, id: string, change: (row: typeof post.$inferSelect) => Partial<typeof post.$inferInsert>) {
  const slug = await db.transaction(async (tx) => {
    const row = await lockPost(tx, scope, id);
    await tx
      .update(post)
      .set({ ...change(row), updatedAt: new Date(), updatedById: scope.userId ?? null })
      .where(eq(post.id, id));
    return (await loadSite(tx, scope.siteId)).slug;
  });
  await notifyRevalidate(slug, [postTag(id)]);
  return getPost(scope, id);
}

/**
 * Puts the post live. The date shown is `publishedAt`, else the one it had,
 * else now. Also changes the date of a post that is already live.
 */
export async function publishPost(scope: Scope, id: string, opts: { publishedAt?: Date } = {}): Promise<PostDetail> {
  if (opts.publishedAt && opts.publishedAt > new Date()) throw invalid("publishedAt", "The publish date can't be in the future.");
  return setStatus(scope, id, (row) => ({ status: "PUBLISHED", publishedAt: opts.publishedAt ?? row.publishedAt ?? new Date() }));
}

/** Back to draft. The date is kept for when it is published again. */
export async function unpublishPost(scope: Scope, id: string): Promise<PostDetail> {
  return setStatus(scope, id, () => ({ status: "DRAFT" }));
}

export async function deletePost(scope: Scope, id: string) {
  const { slug, live } = await db.transaction(async (tx) => {
    const row = await lockPost(tx, scope, id);
    await tx.delete(post).where(eq(post.id, id));
    return { slug: (await loadSite(tx, scope.siteId)).slug, live: row.status === "PUBLISHED" };
  });
  if (live) await notifyRevalidate(slug, [postTag(id)]);
}

// --------------------------------------------------------------- reading ---

type PostRow = typeof post.$inferSelect;

async function loadImages(ids: string[]) {
  const unique = [...new Set(ids)];
  const rows = unique.length
    ? await db
        .select({ id: asset.id, organizationId: asset.organizationId, key: asset.key, width: asset.width, height: asset.height, alt: asset.alt })
        .from(asset)
        .where(inArray(asset.id, unique))
    : [];
  return new Map(
    rows.map((a): [string, PostImage] => [
      a.id,
      { assetId: a.id, url: mediaUrl(a.organizationId, a.id, extOf(a.key)), width: a.width, height: a.height, alt: a.alt },
    ]),
  );
}

async function loadCategories(postIds: string[]) {
  if (!postIds.length) return new Map<string, PostCategoryRef[]>();
  const rows = await db
    .select({ postId: postCategory.postId, id: blogCategory.id, name: blogCategory.name, slug: blogCategory.slug })
    .from(postCategory)
    .innerJoin(blogCategory, eq(blogCategory.id, postCategory.blogCategoryId))
    .where(inArray(postCategory.postId, postIds))
    .orderBy(asc(blogCategory.name));
  const byPost = new Map<string, PostCategoryRef[]>();
  for (const { postId, ...category } of rows) byPost.set(postId, [...(byPost.get(postId) ?? []), category]);
  return byPost;
}

const summary = (row: PostRow, images: Map<string, PostImage>, categories: Map<string, PostCategoryRef[]>): PostSummary => ({
  id: row.id,
  slug: row.slug,
  locale: row.locale,
  title: row.title,
  excerpt: row.excerpt,
  status: row.status,
  cover:
    (row.coverAssetId && images.get(row.coverAssetId)) ||
    (row.coverImage ? { assetId: null, url: row.coverImage, width: null, height: null, alt: "" } : null),
  categories: categories.get(row.id) ?? [],
  tags: row.tags,
  readingMinutes: row.readingMinutes,
  publishedAt: row.publishedAt,
  updatedAt: row.updatedAt,
});

async function detail(row: PostRow): Promise<PostDetail> {
  const [images, categories] = await Promise.all([
    loadImages([...(row.coverAssetId ? [row.coverAssetId] : []), ...row.gallery.map((g) => g.assetId)]),
    loadCategories([row.id]),
  ]);
  return {
    ...summary(row, images, categories),
    bodyHtml: row.bodyHtml,
    // A picture deleted from the library drops out.
    gallery: row.gallery.flatMap((g) => {
      const image = images.get(g.assetId);
      return image ? [{ ...image, alt: g.alt || image.alt }] : [];
    }),
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
  };
}

/** Any post of the site, whatever its status. */
export async function getPost(scope: Scope, id: string): Promise<PostDetail> {
  const [row] = await db.select().from(post).where(and(eq(post.id, id), eq(post.siteId, scope.siteId)));
  if (!row) throw new NotFoundError("Post");
  return detail(row);
}

const visible = (includeDrafts?: boolean): PostStatus[] => (includeDrafts ? ["DRAFT", "PUBLISHED"] : ["PUBLISHED"]);

/** Storefront read. `includeDrafts` only behind a granted site preview. */
export async function publishedPost(siteId: string, slug: string, opts: { locale: string; includeDrafts?: boolean }): Promise<PostDetail | null> {
  const [row] = await db
    .select()
    .from(post)
    .where(and(eq(post.siteId, siteId), eq(post.locale, opts.locale), eq(post.slug, slug), inArray(post.status, visible(opts.includeDrafts))));
  return row ? detail(row) : null;
}

export const POSTS_PER_PAGE = 12;
export const POSTS_PER_PAGE_MAX = 50;

export type PostFilter = {
  /** Omit for every language. */
  locale?: string;
  /** Defaults to published only. */
  status?: PostStatus[];
  /** Category slug. */
  category?: string;
  /** Tag, upper and lower case alike. */
  tag?: string;
  /** Part of the title. */
  search?: string;
  /** Slug of a post to find company for: it is left out, posts sharing a category come first. */
  relatedTo?: string;
  page?: number;
  limit?: number;
};

export type PostListResult = { posts: PostSummary[]; total: number; page: number; limit: number; pageCount: number };

// Raw "post"."id" on purpose: Drizzle renders ${post.id} unqualified in a single-table select, which would bind to the inner table.
const inCategories = (ids: string[]) =>
  sql`exists (select 1 from "post_category" pc where pc."post_id" = "post"."id" and pc."blog_category_id" in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)}))`;

/** Newest first; drafts sort by when they were created. */
export async function listPosts(siteId: string, filter: PostFilter = {}): Promise<PostListResult> {
  const limit = Math.min(Math.max(Math.trunc(filter.limit ?? POSTS_PER_PAGE), 1), POSTS_PER_PAGE_MAX);
  const page = Math.max(Math.trunc(filter.page ?? 1), 1);
  const search = filter.search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  const inLocale = filter.locale ? eq(post.locale, filter.locale) : undefined;

  const related = filter.relatedTo
    ? await db
        .select({ categoryId: postCategory.blogCategoryId })
        .from(post)
        .innerJoin(postCategory, eq(postCategory.postId, post.id))
        .where(and(eq(post.siteId, siteId), inLocale, eq(post.slug, filter.relatedTo)))
    : [];

  const where = and(
    eq(post.siteId, siteId),
    inLocale,
    inArray(post.status, filter.status ?? visible()),
    filter.category
      ? sql`exists (select 1 from "post_category" pc join "blog_category" c on c."id" = pc."blog_category_id" where pc."post_id" = "post"."id" and c."slug" = ${filter.category})`
      : undefined,
    filter.tag?.trim() ? sql`exists (select 1 from unnest("post"."tags") t where lower(t) = lower(${filter.tag.trim()}))` : undefined,
    search ? sql`"post"."title" ilike ${`%${search}%`}` : undefined,
    filter.relatedTo ? ne(post.slug, filter.relatedTo) : undefined,
  );
  const [rows, [counted]] = await Promise.all([
    db
      .select()
      .from(post)
      .where(where)
      .orderBy(
        ...(related.length ? [desc(inCategories(related.map((r) => r.categoryId)))] : []),
        desc(sql`coalesce(${post.publishedAt}, ${post.createdAt})`),
        desc(post.id),
      )
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(post).where(where),
  ]);
  const [images, categories] = await Promise.all([
    loadImages(rows.flatMap((r) => r.coverAssetId ?? [])),
    loadCategories(rows.map((r) => r.id)),
  ]);
  const total = counted!.total;
  return { posts: rows.map((r) => summary(r, images, categories)), total, page, limit, pageCount: Math.ceil(total / limit) };
}

// ------------------------------------------------------------ categories ---

export async function listPostCategories(siteId: string): Promise<PostCategoryRef[]> {
  return db
    .select({ id: blogCategory.id, name: blogCategory.name, slug: blogCategory.slug })
    .from(blogCategory)
    .where(eq(blogCategory.siteId, siteId))
    .orderBy(asc(blogCategory.name));
}

/** Categories with at least one post to show in a language, by name. */
export async function usedPostCategories(siteId: string, filter: Pick<PostFilter, "locale" | "status"> = {}): Promise<PostCategoryRef[]> {
  return db
    .selectDistinct({ id: blogCategory.id, name: blogCategory.name, slug: blogCategory.slug })
    .from(blogCategory)
    .innerJoin(postCategory, eq(postCategory.blogCategoryId, blogCategory.id))
    .innerJoin(post, eq(post.id, postCategory.postId))
    .where(and(eq(blogCategory.siteId, siteId), filter.locale ? eq(post.locale, filter.locale) : undefined, inArray(post.status, filter.status ?? visible())))
    .orderBy(asc(blogCategory.name));
}

export async function createPostCategory(scope: Scope, input: { name: string; slug?: string }): Promise<PostCategoryRef> {
  const name = input.name.trim();
  if (!name) throw invalid("name", "Give the category a name.");
  const slug = toSlug(input.slug?.trim() || name);
  if (!slug) throw invalid("slug", "Use letters, numbers and dashes.");
  const [row] = await db
    .insert(blogCategory)
    .values({ siteId: scope.siteId, name, slug })
    .onConflictDoNothing()
    .returning({ id: blogCategory.id, name: blogCategory.name, slug: blogCategory.slug });
  if (!row) throw invalid("slug", `"${slug}" is already used by another category.`);
  return row;
}
