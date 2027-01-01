import { Elysia, t } from "elysia";
import * as studio from "@qubo/studio";
import { previewGranted } from "../lib/preview";
import { tenancy } from "../plugins/tenancy";

/** Anonymous blog reads. Sites without the `blog` capability answer 404. */
export const blog = new Elysia({ prefix: "/blog" })
  .use(tenancy)
  .get(
    "/posts",
    async ({ site, query, status, headers }) => {
      if (!site) return status(400, { error: "site_not_resolved" });
      if (!site.capabilities.includes("blog")) return status(404, { error: "not_found" });
      return studio.listPosts(site.id, {
        locale: query.locale || site.locale,
        status: (await previewGranted(site.id, headers)) ? ["DRAFT", "PUBLISHED"] : ["PUBLISHED"],
        category: query.category,
        tag: query.tag,
        relatedTo: query.related,
        page: query.page,
        limit: query.limit,
      });
    },
    {
      query: t.Object({
        page: t.Optional(t.Integer({ minimum: 1, maximum: 100_000 })),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: studio.POSTS_PER_PAGE_MAX })),
        category: t.Optional(t.String()),
        tag: t.Optional(t.String()),
        locale: t.Optional(t.String()),
        related: t.Optional(t.String()),
      }),
    },
  )
  .get(
    "/categories",
    async ({ site, query, status, headers }) => {
      if (!site) return status(400, { error: "site_not_resolved" });
      if (!site.capabilities.includes("blog")) return status(404, { error: "not_found" });
      const categories = await studio.usedPostCategories(site.id, {
        locale: query.locale || site.locale,
        status: (await previewGranted(site.id, headers)) ? ["DRAFT", "PUBLISHED"] : ["PUBLISHED"],
      });
      return { categories };
    },
    { query: t.Object({ locale: t.Optional(t.String()) }) },
  )
  .get(
    "/posts/:slug",
    async ({ site, params, query, status, headers }) => {
      if (!site) return status(400, { error: "site_not_resolved" });
      if (!site.capabilities.includes("blog")) return status(404, { error: "not_found" });
      const locale = query.locale || site.locale;
      const granted = await previewGranted(site.id, headers);
      if (!granted && query.preview) {
        const grant = studio.verifyPreviewToken(query.preview);
        const post = grant?.siteId === site.id ? await studio.publishedPost(site.id, params.slug, { locale, includeDrafts: true }) : null;
        if (!post || post.id !== grant?.documentId) return status(403, { error: "invalid_preview_token" });
        return { post };
      }
      const post = await studio.publishedPost(site.id, params.slug, { locale, includeDrafts: granted });
      return post ? { post } : status(404, { error: "not_found" });
    },
    { query: t.Object({ locale: t.Optional(t.String()), preview: t.Optional(t.String()) }) },
  );
