import { notFound } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { listPostCategories } from "@qubo/studio";
import { localePrefix } from "@qubo/shared/locale-url";
import { removePost, savePost } from "@/app/blog-actions";
import { PostEditor, type PostEditorValues } from "@/components/blog/post-editor";
import { PostStatusBadge } from "@/components/blog/status-badge";
import { Page } from "@/components/page";
import { ConfirmAction } from "@/components/settings/action-buttons";
import { SettingsForm } from "@/components/settings/settings-form";
import { Button } from "@/components/ui/button";
import { requireSite } from "@/lib/admin";
import { localeName } from "@/lib/format";
import { loadPostForm, postTags } from "@/lib/posts";
import { getLocales } from "@/lib/queries";

const uuid = /^[0-9a-f-]{36}$/i;

export async function generateMetadata() {
  const t = await getTranslations("blog.editor");
  return { title: t("metaTitle") };
}

export default async function PostPage({ params }: { params: Promise<{ site: string; id: string }> }) {
  const { site: slug, id } = await params;
  const { site, siteId } = await requireSite(slug, "read");
  const isNew = id === "new";
  if (!(site.capabilities ?? []).includes("blog") || (!isNew && !uuid.test(id))) notFound();

  const [loaded, siteLocales, categories, tagSuggestions, t, format, uiLocale] = await Promise.all([
    isNew ? null : loadPostForm(siteId, id),
    getLocales(siteId),
    listPostCategories(siteId),
    postTags(siteId),
    getTranslations("blog.editor"),
    getFormatter(),
    getLocale(),
  ]);
  if (!isNew && !loaded) notFound();

  const post = loaded?.post;
  const live = post?.status === "PUBLISHED";
  const ownAlt = new Map((loaded ? (JSON.parse(String(loaded.values.gallery)) as { assetId: string; alt?: string }[]) : []).map((g) => [g.assetId, g.alt]));
  const initial: PostEditorValues = {
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    locale: post?.locale ?? site.locale,
    excerpt: post?.excerpt ?? "",
    bodyHtml: post?.bodyHtml ?? "",
    cover: post?.cover?.assetId ? { assetId: post.cover.assetId, url: post.cover.url, alt: post.cover.alt } : null,
    gallery: (post?.gallery ?? []).flatMap((g) => (g.assetId ? [{ assetId: g.assetId, url: g.url, alt: ownAlt.get(g.assetId) }] : [])),
    categoryIds: post?.categories.map((c) => c.id) ?? [],
    tags: post?.tags ?? [],
    metaTitle: post?.metaTitle ?? "",
    metaDescription: post?.metaDescription ?? "",
  };
  // The post's own language stays listed even when the site has since dropped it.
  const codes = [...new Set([site.locale, ...siteLocales.map((l) => l.locale), initial.locale])];

  return (
    <Page
      title={post?.title ?? t("newTitle")}
      backHref={`/${site.slug}/blog`}
      width="wide"
      badge={post ? <PostStatusBadge live={live} /> : undefined}
      actions={
        post ? (
          <>
            {site.url && (
              <Button variant="outline" size="sm" asChild>
                <a href={`/${site.slug}/blog/${post.id}/preview`} target="_blank" rel="noreferrer">
                  <ExternalLink /> {live ? t("view") : t("preview")}
                </a>
              </Button>
            )}
            <ConfirmAction
              action={removePost}
              fields={{ site: site.slug, id: post.id }}
              trigger={
                <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 /> {t("delete.button")}
                </Button>
              }
              title={t("delete.title", { title: post.title })}
              description={live ? t("delete.live") : t("delete.draft")}
              confirmLabel={t("delete.confirm")}
              destructive
            />
          </>
        ) : undefined
      }
    >
      <SettingsForm action={savePost} className="@container" noun="post" base={loaded?.values} watch={post ? { table: "post", id: post.id } : undefined}>
        <input type="hidden" name="site" value={site.slug} />
        <input type="hidden" name="id" value={id} />
        <PostEditor
          site={{ slug: site.slug, id: siteId }}
          initial={initial}
          live={live && post.publishedAt ? { since: format.dateTime(post.publishedAt, { day: "numeric", month: "long", year: "numeric" }) } : null}
          locales={codes.map((code) => ({ code, name: localeName(code, uiLocale), prefix: localePrefix(code, site.locale) }))}
          categories={categories.map(({ id, name }) => ({ id, name }))}
          tagSuggestions={tagSuggestions}
          footer={post ? <p className="px-1 text-xs text-muted-foreground">{t("updated", { time: format.relativeTime(post.updatedAt) })}</p> : undefined}
        />
      </SettingsForm>
    </Page>
  );
}
