import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@qubo/db/client";
import { asset, organization, site, siteLocale, user } from "@qubo/db/schema";
import { eq } from "drizzle-orm";
import {
  NotFoundError,
  ValidationError,
  createPost,
  createPostCategory,
  usedPostCategories,
  deletePost,
  getPost,
  listPosts,
  publishPost,
  publishedPost,
  unpublishPost,
  updatePost,
  type Scope,
} from "../src";

const tag = `p${Date.now().toString(36)}`;
const userId = `posts-test-${tag}`;
const orgIds: string[] = [];
let a: Scope;
let b: Scope;
let photo = "";
let foreignPhoto = "";
let pdf = "";

const addAsset = async (organizationId: string, mimeType: string, name: string) => {
  const [row] = await db
    .insert(asset)
    .values({ organizationId, key: `${organizationId}/${name}`, filename: name, mimeType, size: 1, width: 800, height: 600, alt: "From the library" })
    .returning({ id: asset.id });
  return row!.id;
};

beforeAll(async () => {
  await db.insert(user).values({ id: userId, name: "Posts Test", email: `${tag}@posts.test` });
  const orgs = await db
    .insert(organization)
    .values(["one", "two"].map((n) => ({ name: n, slug: `posts-${n}-${tag}` })))
    .returning({ id: organization.id });
  orgIds.push(...orgs.map((o) => o.id));
  const sites = await db
    .insert(site)
    .values(orgIds.map((organizationId, i) => ({ organizationId, name: `S${i}`, slug: `posts-${i}-${tag}`, ownerId: userId, locale: "fr-BE", capabilities: ["blog" as const] })))
    .returning({ id: site.id });
  a = { siteId: sites[0]!.id, userId };
  b = { siteId: sites[1]!.id, userId };
  await db.insert(siteLocale).values({ siteId: a.siteId, locale: "nl-BE", isPublished: true });
  photo = await addAsset(orgIds[0]!, "image/webp", `${tag}.webp`);
  pdf = await addAsset(orgIds[0]!, "application/pdf", `${tag}.pdf`);
  foreignPhoto = await addAsset(orgIds[1]!, "image/webp", `${tag}-2.webp`);
});

afterAll(async () => {
  for (const id of orgIds) await db.delete(organization).where(eq(organization.id, id));
  await db.delete(user).where(eq(user.id, userId));
});

const issuePath = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e instanceof ValidationError ? e.issues[0]?.path : e),
  );

describe("slugs", () => {
  it("come from the title and get a number when taken", async () => {
    const first = await createPost(a, { title: "Été à Liège / 2025" });
    const second = await createPost(a, { title: "Été à Liège / 2025" });
    expect([first.slug, second.slug]).toEqual(["ete-a-liege-2025", "ete-a-liege-2025-2"]);
  });

  it("refuse a chosen slug that is taken or reserved", async () => {
    await createPost(a, { title: "Taken", slug: "taken" });
    expect(await issuePath(createPost(a, { title: "Other", slug: "Taken" }))).toBe("slug");
    expect(await issuePath(createPost(a, { title: "Other", slug: "page" }))).toBe("slug");
    expect((await createPost(a, { title: "Page" })).slug).toBe("page-2");
  });

  it("may repeat in another language", async () => {
    await createPost(a, { title: "Mobi", slug: "mobi" });
    expect((await createPost(a, { title: "Mobi", slug: "mobi", locale: "nl-BE" })).slug).toBe("mobi");
    expect(await issuePath(createPost(a, { title: "Mobi", locale: "de-DE" }))).toBe("locale");
  });

  it("give the slug message when two saves race", async () => {
    const results = await Promise.allSettled([1, 2, 3].map(() => createPost(a, { title: "Race", slug: "race" })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(ValidationError);
  });
});

describe("body", () => {
  it("keeps editor markup and internal links, drops scripts", async () => {
    const { bodyHtml } = await createPost(a, {
      title: "Body",
      bodyHtml:
        '<h1>Top</h1><p style="text-align: center; color: red" onclick="x()">Hi <a href="page:contact">us</a><a href="javascript:alert(1)">bad</a></p>' +
        '<img src="/api/media/o/a.webp" alt="A" onerror="x()"><img src="data:image/png;base64,AA"><script>alert(1)</script><iframe src="https://x.y"></iframe>',
    });
    expect(bodyHtml).toBe(
      '<h2>Top</h2><p style="text-align:center">Hi <a href="page:contact">us</a><a>bad</a></p><img src="/api/media/o/a.webp" alt="A" />',
    );
  });

  it("sets the reading time, and clears it with the body", async () => {
    const post = await createPost(a, { title: "Long", bodyHtml: `<p>${"mot ".repeat(200)}</p><p>un</p>` });
    expect(post.readingMinutes).toBe(2);
    const emptied = await updatePost(a, post.id, { bodyHtml: "<p></p>" });
    expect([emptied.bodyHtml, emptied.readingMinutes]).toEqual([null, null]);
  });
});

describe("images", () => {
  it("resolve to media URLs, with the post's own alt first", async () => {
    const post = await createPost(a, { title: "Pics", coverAssetId: photo, gallery: [{ assetId: photo, alt: "Mine" }, { assetId: photo }] });
    expect(post.cover).toMatchObject({ assetId: photo, width: 800, height: 600, alt: "From the library" });
    expect(post.cover!.url).toContain(`${photo}.webp`);
    expect(post.gallery.map((g) => g.alt)).toEqual(["Mine", "From the library"]);
  });

  it("must be images of the site's organisation", async () => {
    expect(await issuePath(createPost(a, { title: "X", coverAssetId: foreignPhoto }))).toBe("coverAssetId");
    expect(await issuePath(createPost(a, { title: "X", gallery: [{ assetId: photo }, { assetId: pdf }] }))).toBe("gallery.1");
  });
});

describe("publishing", () => {
  it("shows a post only while it is published and keeps its date", async () => {
    const { id, slug } = await createPost(a, { title: "Life" });
    const read = (includeDrafts?: boolean) => publishedPost(a.siteId, slug, { locale: "fr-BE", includeDrafts });
    expect(await read()).toBeNull();
    expect((await read(true))?.id).toBe(id);

    const publishedAt = new Date("2024-03-01T10:00:00Z");
    await publishPost(a, id, { publishedAt });
    expect((await read())?.publishedAt).toEqual(publishedAt);
    await unpublishPost(a, id);
    expect(await read()).toBeNull();
    expect((await publishPost(a, id)).publishedAt).toEqual(publishedAt);
  });

  it("refuses a future date", async () => {
    const { id } = await createPost(a, { title: "Later" });
    expect(await issuePath(publishPost(a, id, { publishedAt: new Date(Date.now() + 86_400_000) }))).toBe("publishedAt");
  });
});

describe("saving", () => {
  it("leaves absent fields alone and refuses a stale save", async () => {
    const post = await createPost(a, { title: "Stale", excerpt: "Keep", tags: [" Mobi ", "mobi", "Dépôt"] });
    expect(post.tags).toEqual(["Mobi", "Dépôt"]);
    const saved = await updatePost(a, post.id, { title: "Fresh" }, { baseUpdatedAt: post.updatedAt });
    expect(saved).toMatchObject({ title: "Fresh", excerpt: "Keep", slug: "stale" });
    await expect(updatePost(a, post.id, { title: "Old tab" }, { baseUpdatedAt: post.updatedAt })).rejects.toMatchObject({ code: "conflict" });
  });

  it("never reaches another site's post or category", async () => {
    const { id } = await createPost(b, { title: "Theirs" });
    const theirs = await createPostCategory(b, { name: "Theirs" });
    await expect(getPost(a, id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(updatePost(a, id, { title: "Mine" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(deletePost(a, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await issuePath(createPost(a, { title: "X", categoryIds: [theirs.id] }))).toBe("categoryIds");
  });
});

describe("lists", () => {
  let first = "";
  beforeAll(async () => {
    const news = await createPostCategory(b, { name: "Actualités" });
    const guides = await createPostCategory(b, { name: "Guides" });
    const add = async (title: string, day: string, categoryIds: string[], tags: string[] = []) => {
      const { id, slug } = await createPost(b, { title, categoryIds, tags });
      await publishPost(b, id, { publishedAt: new Date(`2024-01-${day}T00:00:00Z`) });
      return slug;
    };
    first = await add("One 100%", "01", [news.id, guides.id], ["Mobi"]);
    await add("Two", "02", [news.id]);
    await add("Three", "03", [guides.id], ["mobi"]);
    await add("Four", "04", []);
  });

  const titles = async (filter: Parameters<typeof listPosts>[1]) => (await listPosts(b.siteId, filter)).posts.map((p) => p.title);

  it("are newest first and paged, without drafts", async () => {
    expect(await listPosts(b.siteId, { limit: 3, page: 2 })).toMatchObject({ total: 4, pageCount: 2, page: 2, posts: [{ title: "One 100%" }] });
    expect(await titles({ limit: 3 })).toEqual(["Four", "Three", "Two"]);
  });

  it("filter by category, tag, title and language", async () => {
    expect(await titles({ category: "guides" })).toEqual(["Three", "One 100%"]);
    expect(await titles({ tag: "MOBI" })).toEqual(["Three", "One 100%"]);
    expect(await titles({ search: "0%" })).toEqual(["One 100%"]);
    expect(await titles({ locale: "nl-BE" })).toEqual([]);
  });

  it("put posts sharing a category first when related, without repeats or the post itself", async () => {
    expect(await titles({ relatedTo: first })).toEqual(["Three", "Two", "Four"]);
    expect(await titles({ relatedTo: "two" })).toEqual(["One 100%", "Four", "Three"]);
  });

  it("come with the categories that have a post to show, per language", async () => {
    const empty = await createPostCategory(b, { name: "Brouillons" });
    await createPost(b, { title: "Hidden", categoryIds: [empty.id] });
    const names = async (filter: Parameters<typeof usedPostCategories>[1]) => (await usedPostCategories(b.siteId, filter)).map((c) => c.name);
    expect(await names({ status: ["PUBLISHED"] })).toEqual(["Actualités", "Guides"]);
    expect(await names({ status: ["DRAFT", "PUBLISHED"] })).toEqual(["Actualités", "Brouillons", "Guides"]);
    expect(await names({ status: ["PUBLISHED"], locale: "nl-BE" })).toEqual([]);
  });

  it("carry every category of a post", async () => {
    const { posts } = await listPosts(b.siteId, { search: "One" });
    expect(posts[0]!.categories.map((c) => c.slug)).toEqual(["actualites", "guides"]);
  });
});
