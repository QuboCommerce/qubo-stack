import { registry, walkNodes, type ArticleData, type DocumentData, type PostCard, type PostFilterLinks, type PostListData } from "@qubo/blocks";
import type { PostDetail, PostListParams, PostSummary, RenderDocument } from "@qubo/storefront";
import type { Storefront } from "./site";

/** The blog's API answers as the data its blocks render. */

type Image = NonNullable<PostSummary["cover"]>;

const toImage = (i: Image) => ({ src: i.url, alt: i.alt, width: i.width ?? undefined, height: i.height ?? undefined });

const day = (sf: Storefront, iso: string | null) => (iso ? new Intl.DateTimeFormat(sf.locale, { dateStyle: "long" }).format(new Date(iso)) : undefined);

const toCard = (sf: Storefront, p: PostSummary): PostCard => ({
  title: p.title,
  href: `${sf.basePath}/blog/${encodeURIComponent(p.slug)}`,
  excerpt: p.excerpt ?? undefined,
  date: day(sf, p.publishedAt),
  minutes: p.readingMinutes ?? undefined,
  category: p.categories[0]?.name,
  tags: p.tags,
  image: p.cover ? toImage(p.cover) : undefined,
});

export const toArticle = (sf: Storefront, p: PostDetail): ArticleData => ({
  title: p.title,
  excerpt: p.excerpt ?? undefined,
  date: day(sf, p.publishedAt),
  dateTime: p.publishedAt ?? undefined,
  minutes: p.readingMinutes ?? undefined,
  category: p.categories[0]?.name,
  cover: p.cover ? toImage(p.cover) : undefined,
  html: p.bodyHtml ?? undefined,
  gallery: p.gallery.map(toImage),
});

type ListProps = { id: string; limit?: number; category?: string; tag?: string; filter?: string };

const listParams = ({ limit, category, tag }: ListProps): PostListParams & { limit: number } => ({
  limit: Math.min(Math.max(Number(limit) || 3, 1), 12),
  category: category?.trim() || undefined,
  tag: tag?.trim() || undefined,
});

export const postCards = async (sf: Storefront, props: ListProps, related?: string): Promise<PostCard[]> =>
  ((await sf.client.listPosts({ ...listParams(props), related }))?.posts ?? []).map((p) => toCard(sf, p));

const filterAnchor = "post-filter";

/** Category links above a list. Every link leads to the blog page; a list limited to a category or tag has none. */
export async function postFilter(sf: Storefront, props: ListProps, chosen?: string): Promise<PostFilterLinks | undefined> {
  if (props.filter !== "categories" || props.category?.trim() || props.tag?.trim()) return undefined;
  const categories = (await sf.client.listPostCategories()) ?? [];
  if (!categories.length) return undefined;
  const blog = `${sf.basePath}/blog`;
  return {
    all: `${blog}#${filterAnchor}`,
    items: categories.map((c) => ({ name: c.name, href: `${blog}?category=${encodeURIComponent(c.slug)}#${filterAnchor}`, active: c.slug === chosen })),
  };
}

/** The list `/blog/page/N` turns the pages of: the first one that shows every post, else the first one. */
function mainList(body: RenderDocument): ListProps | undefined {
  const lists: ListProps[] = [];
  walkNodes(body as DocumentData, registry, ({ node }) => {
    if (node.type === "PostList") lists.push(node.props as unknown as ListProps);
  });
  return lists.find((l) => !l.category?.trim() && !l.tag?.trim()) ?? lists[0];
}

/** Page `number` of the blog page's main list, or null when there is no such page. A category the filter does not offer counts as none. */
export async function mainPostList(sf: Storefront, body: RenderDocument, number: number, category?: string): Promise<{ id: string; list: PostListData; category?: string } | null> {
  const props = mainList(body);
  if (!props) return null;
  const params = listParams(props);
  const filter = await postFilter(sf, props, category);
  const chosen = filter?.items.some((i) => i.active) ? category : undefined;
  const res = await sf.client.listPosts({ ...params, category: chosen ?? params.category, page: number });
  if (!res || (number > 1 && !res.posts.length)) return null;
  return {
    id: props.id,
    category: chosen,
    list: {
      items: res.posts.map((p) => toCard(sf, p)),
      filter: filter && { ...filter, anchor: filterAnchor },
      page: { number, size: params.limit, total: res.total, path: `${sf.basePath}/blog`, segment: "page", params: chosen ? { category: chosen } : undefined },
    },
  };
}

/** A post or a page of the list exists in one language, so the switch leads to the other languages' blog page. */
export const blogPaths = (sf: Storefront) => Object.fromEntries(sf.locales.filter((l) => l.locale !== sf.locale).map((l) => [l.locale, "/blog"]));
