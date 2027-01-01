import type { Metadata } from "next";
import { cache } from "react";
import { DocumentFonts, NodeStyles, pageFrame, pageKind, pageKinds, pageSettings, registry, walkNodes, type DocumentData, type RenderMetadata, type SiteType, type Capability } from "@qubo/blocks";
import type { CollectionHeaderData, PostListData, ProductCard, ProductDetailData, SiteTreeGroup, SiteTreeItem } from "@qubo/blocks";
import { QuboRender } from "@qubo/blocks/render";
import { runtimeTheme } from "@qubo/blocks/runtime";
import type { CategoryNode, CollectionSummary, PostDetail, ProductDetail, ProductListItem, RenderDocument } from "@qubo/storefront";
import { localeLinks, logicalPath, requestPath, type Storefront } from "./site";
import { tidyName } from "./names";
import { postCards, postFilter, toArticle } from "./posts";
import { reviewsData } from "./reviews";
export { tidyName };
import { appIconUrl } from "./app";
import { homeLabel, plainText, siteHead, siteTitle } from "./seo";
import { adminOrigin } from "./hosts";
import { StaffBar } from "@/components/staff-bar";
import { FormEnhancer } from "@/components/form-enhancer";
import { SiteRuntime } from "@/components/site-runtime";

/** What the current route is about; dynamic blocks default to it. */
export type ViewContext = {
  /** Handle on /collections/<handle>: `all`, a category, a collection or the sale page. */
  collection?: string;
  /** Product on /products/<slug>; feeds ProductDetail and is excluded from its own grids. */
  product?: ProductDetail;
  /** Post on /blog/<slug>; feeds the post blocks and is left out of its related posts. */
  article?: PostDetail;
  /** The blog page's main post list, already loaded: its node id and data. */
  posts?: { id: string; list: PostListData };
  /** Search query on /search?q=. */
  query?: string;
  /** `?page=N` on search and collection pages; grids that follow the page paginate with it. */
  page?: number;
  /** This page's path per locale when it differs from the current one (translated page slugs). */
  paths?: Record<string, string>;
};

/** Root-relative path under the locale prefix being rendered. */
const at = (sf: Storefront, path: string) => (sf.basePath && path.startsWith("/") ? (path === "/" ? sf.basePath : `${sf.basePath}${path}`) : path);

function toDetail(p: ProductDetail): ProductDetailData {
  const first = p.variants[0];
  return {
    slug: p.slug,
    title: tidyName(p.name),
    brand: p.brand,
    description: p.description,
    sku: p.variants.length === 1 ? (first?.sku ?? null) : null,
    images: p.images.map((i) => ({ src: i.url, alt: i.alt ?? tidyName(p.name) })),
    price: first?.price ?? p.basePrice,
    compareAt: p.compareAtPrice,
    variants: p.variants.map((v) => ({ id: v.id, name: v.name, price: v.price, available: v.available })),
  };
}

const empty: RenderDocument = { root: { props: {} }, content: [] };

/** The documents one page is made of. App and TV screens leave parts of the site out. */
function pageParts(sf: Storefront, body: RenderDocument) {
  const frame = pageFrame(body.root?.props);
  return { header: frame.header ? sf.header : null, page: body, footer: frame.footer ? sf.footer : null, overlay: frame.overlay ? sf.overlay : null };
}

/** Header + body + footer + overlay as one document, so the theme root and styles are emitted once. */
function compose(body: RenderDocument, pieces: ReturnType<typeof pageParts>): DocumentData {
  const parts = Object.values(pieces).map((p) => p ?? empty);
  return {
    root: body.root ?? { props: {} },
    content: parts.flatMap((p) => p.content ?? []),
    zones: Object.assign({}, ...parts.map((p) => p.zones ?? {})),
  } as DocumentData;
}

function money(sf: Storefront, amount: string | null) {
  if (amount == null) return undefined;
  const value = Number(amount);
  if (!Number.isFinite(value)) return undefined;
  return new Intl.NumberFormat(sf.locale, { style: "currency", currency: sf.site.currency }).format(value);
}

/** Virtual collection of discounted products, unless a real category already uses the slug. */
export const SALE_HANDLE = "promotions";

export function saleTitle(locale: string): string {
  const lang = locale.slice(0, 2);
  return lang === "fr" ? "Promotions" : lang === "nl" ? "Promoties" : "On sale";
}

/** What `/collections/<handle>` shows. */
export type CollectionHit =
  | { kind: "all"; categories: CategoryNode[] }
  | { kind: "category"; category: CategoryNode; categories: CategoryNode[] }
  | { kind: "collection"; collection: CollectionSummary; categories: CategoryNode[] }
  | { kind: "sale"; categories: CategoryNode[] };

/**
 * Resolves a collection handle: `all`, then a category slug, then a published collection,
 * then the virtual sale page. Collections are only fetched when no category matched.
 * Memoised per request, so the page, its metadata and every block share one lookup.
 */
export const resolveCollection = cache(async (sf: Storefront, handle: string): Promise<CollectionHit | null> => {
  const categories = await sf.client.getCategories();
  if (handle === "all") return { kind: "all", categories };
  const category = categories.find((c) => c.slug === handle);
  if (category) return { kind: "category", category, categories };
  const collections = await sf.client.getCollections().catch((error) => {
    // A collections outage must not take the sale page down with it.
    console.warn("[storefront] collections failed", error);
    return [] as CollectionSummary[];
  });
  const collection = collections.find((c) => c.slug === handle);
  if (collection) return { kind: "collection", collection, categories };
  return handle === SALE_HANDLE ? { kind: "sale", categories } : null;
});

/** Whole-percent saving when the compare-at price is above the price, else null. */
export function salePercent(price: string | null, compareAt: string | null): number | null {
  const now = Number(price);
  const was = Number(compareAt);
  if (!compareAt || !Number.isFinite(now) || !Number.isFinite(was) || was <= now || was <= 0) return null;
  const pct = Math.round((1 - now / was) * 100);
  return pct > 0 ? pct : null;
}

function toCard(sf: Storefront, p: ProductListItem): ProductCard {
  const pct = salePercent(p.price, p.compareAtPrice);
  return {
    title: tidyName(p.name),
    href: at(sf, `/products/${p.slug}`),
    image: p.image ? { src: p.image, alt: tidyName(p.name) } : undefined,
    price: money(sf, p.price),
    compareAt: pct ? money(sf, p.compareAtPrice) : undefined,
    badge: pct ? `−${pct}%` : undefined,
  };
}

/** Product list filter for a collection handle (`all`, the sale page, a collection or a category). */
async function collectionFilter(sf: Storefront, handle: string | undefined) {
  const hit = handle && handle !== "all" ? await resolveCollection(sf, handle) : null;
  const onSale = hit?.kind === "sale";
  const collection = hit?.kind === "collection" ? handle : undefined;
  // An unknown handle still goes out as a category, which lists nothing.
  const category = handle && handle !== "all" && !onSale && !collection ? handle : undefined;
  return { category, collection, onSale };
}

/** Prefetches data for dynamic blocks into `metadata.data[nodeId]`. */

/** Pages and the collection tree for the SiteTree block, from live data. */
async function siteTree(sf: Storefront, labels: { pages: string; collections: string }): Promise<SiteTreeGroup[]> {
  const catalog = sf.site.capabilities.includes("catalog");
  const [sitemap, categories] = await Promise.all([sf.client.getSitemap(), catalog ? sf.client.getCategories() : Promise.resolve([])]);
  const pages: SiteTreeItem[] = [
    { title: homeLabel(sf.locale), href: at(sf, "/") },
    ...sitemap.pages.filter((p) => pageKinds[pageKind(p.kind)].index).map((p) => ({ title: p.locales[sf.locale]?.title ?? p.title, href: at(sf, `/${p.locales[sf.locale]?.slug ?? p.slug}`) })),
  ];
  const children = (parentId: string | null): SiteTreeItem[] =>
    categories
      .filter((c) => (c.parentId ?? null) === parentId)
      .map((c) => {
        const kids = children(c.id);
        return { title: tidyName(c.name), href: at(sf, `/collections/${c.slug}`), ...(kids.length ? { children: kids } : {}) };
      });
  return [
    { label: labels.pages, items: pages },
    { label: labels.collections, items: catalog ? children(null) : [] },
  ];
}

/** Name, breadcrumb, description, product count and children of the viewed collection. */
async function collectionHeader(sf: Storefront, handle: string, allTitle: string): Promise<CollectionHeaderData | null> {
  const hit = await resolveCollection(sf, handle);
  if (!hit) return null;
  const { categories } = hit;
  const byId = new Map(categories.map((c) => [c.id, c]));
  const home = { label: homeLabel(sf.locale), href: at(sf, "/") };
  if (hit.kind === "sale") return { name: saleTitle(sf.locale), description: null, count: null, crumbs: [home], children: [] };
  if (hit.kind === "collection") {
    const c = hit.collection;
    return { name: c.name, description: c.description, count: c.productCount, crumbs: [home], children: [] };
  }
  if (hit.kind === "all") {
    const roots = categories.filter((c) => !c.parentId);
    return { name: allTitle, description: null, count: null, crumbs: [home], children: roots.map((c) => ({ label: tidyName(c.name), href: at(sf, `/collections/${c.slug}`) })) };
  }
  const current = hit.category;
  const crumbs = [home];
  const chain: typeof categories = [];
  for (let p = current.parentId ? byId.get(current.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) chain.unshift(p);
  crumbs.push(...chain.map((c) => ({ label: tidyName(c.name), href: at(sf, `/collections/${c.slug}`) })));
  // null when the API sent no counts at all, so the block hides the line instead of printing 0
  const subtree = (id: string): number | null => {
    const own = byId.get(id)?.productCount;
    const total = categories.filter((c) => c.parentId === id).reduce<number | null>((n, c) => {
      const sub = subtree(c.id);
      return sub === null ? n : (n ?? 0) + sub;
    }, null);
    return own === undefined ? total : own + (total ?? 0);
  };
  return {
    name: tidyName(current.name),
    description: current.description ?? null,
    count: subtree(current.id),
    crumbs,
    children: categories.filter((c) => c.parentId === current.id).map((c) => ({ label: tidyName(c.name), href: at(sf, `/collections/${c.slug}`) })),
  };
}

async function loadBlockData(sf: Storefront, data: DocumentData, view: ViewContext) {
  const jobs: Promise<[string, unknown]>[] = [];
  walkNodes(data, registry, ({ node }) => {
    if (node.type === "ProductDetail") {
      const id = (node.props as { id: string }).id;
      if (view.product) jobs.push(Promise.resolve([id, toDetail(view.product)]));
      return;
    }
    if (node.type === "SiteTree") {
      const props = node.props as { id: string; pagesLabel?: string; collectionsLabel?: string };
      jobs.push(
        siteTree(sf, { pages: props.pagesLabel || "Pages", collections: props.collectionsLabel || "Collections" })
          .then((groups): [string, unknown] => [props.id, groups])
          .catch((error) => {
            console.warn(`[storefront] SiteTree ${props.id} failed`, error);
            return [props.id, []];
          }),
      );
      return;
    }
    if (node.type === "CollectionHeader") {
      const { id, allTitle } = node.props as { id: string; allTitle?: string };
      if (view.collection) {
        jobs.push(
          collectionHeader(sf, view.collection, allTitle || "All collections")
            .then((d): [string, unknown] => [id, d ?? undefined])
            .catch((error) => {
              console.warn(`[storefront] CollectionHeader ${id} failed`, error);
              return [id, undefined];
            }),
        );
      }
      return;
    }
    if (node.type === "PostList" || node.type === "RelatedPosts") {
      const props = node.props as { id: string; limit?: number; category?: string; tag?: string; filter?: string };
      if (props.id === view.posts?.id) {
        jobs.push(Promise.resolve([props.id, view.posts.list]));
        return;
      }
      if (!sf.site.capabilities.includes("blog")) return;
      jobs.push(
        Promise.all([postCards(sf, props, node.type === "RelatedPosts" ? view.article?.slug : undefined), postFilter(sf, props)])
          .then(([items, filter]): [string, unknown] => [props.id, filter ? { items, filter } : items])
          .catch((error) => {
            console.warn(`[storefront] ${node.type} ${props.id} failed`, error);
            return [props.id, []];
          }),
      );
      return;
    }
    if (node.type === "Reviews") {
      const { id, sources, structuredData } = node.props as { id: string; sources?: { google?: boolean }; structuredData?: boolean };
      jobs.push(reviewsData(sf, { google: Boolean(sources?.google), rating: Boolean(structuredData) }).then((d): [string, unknown] => [id, d]));
      return;
    }
    if (node.type !== "ProductGrid") return;
    const props = node.props as { id: string; source?: string; collection?: string; products?: string; limit?: number };
    const limit = Math.min(Math.max(Number(props.limit) || 8, 1), 48);
    // A grid follows the page when it lists the search results or the collection being viewed.
    const follows = props.source === "search" || (props.source === "collection" && !props.collection?.trim() && Boolean(view.collection) && !view.product);
    jobs.push(
      (async (): Promise<[string, unknown]> => {
        if (follows) {
          const number = view.page ?? 1;
          const offset = (number - 1) * limit;
          const path = (await requestPath()).split("?")[0] || "/";
          const query = props.source === "search" ? view.query : undefined;
          if (props.source === "search" && !query) return [props.id, { items: [], query: "", page: { number: 1, size: limit, total: 0, path } }];
          const res = await sf.client.getProducts(query ? { query, limit, offset } : { ...(await collectionFilter(sf, view.collection!)), limit, offset });
          return [props.id, { items: res.products.map((p) => toCard(sf, p)), query, page: { number, size: limit, total: res.total, path } }];
        }
        let items: ProductListItem[];
        if (props.source === "manual") {
          const slugs = (props.products ?? "").split(/\s+/).filter(Boolean).slice(0, limit);
          const found = await Promise.all(
            slugs.map((slug) =>
              sf.client
                .getProduct(slug)
                .then(({ product: p }): ProductListItem => ({
                  id: p.id,
                  slug: p.slug,
                  name: p.name,
                  description: p.description,
                  brand: p.brand,
                  image: p.images[0]?.url ?? null,
                  compareAtPrice: p.compareAtPrice,
                  price: p.variants[0]?.price ?? p.basePrice,
                  priceSource: p.variants[0]?.priceSource ?? "base",
                }))
                .catch(() => undefined),
            ),
          );
          items = found.filter((p): p is ProductListItem => Boolean(p));
        } else if (props.source === "search") {
          items = view.query ? (await sf.client.getProducts({ query: view.query, limit: limit + 1 })).products : [];
        } else {
          // On a product page an unset collection means "the same shelf as this product".
          const handle = props.source === "collection" ? props.collection?.trim() || view.collection || view.product?.categories[0]?.slug : undefined;
          items = (await sf.client.getProducts({ ...(await collectionFilter(sf, handle)), limit: limit + 1 })).products;
        }
        return [props.id, items.filter((p) => p.slug !== view.product?.slug).slice(0, limit).map((p) => toCard(sf, p))];
      })().catch((error) => {
        console.warn(`[storefront] ProductGrid ${props.id} failed`, error);
        return [props.id, []];
      }),
    );
  });
  return Object.fromEntries(await Promise.all(jobs));
}

/**
 * `page:<primary slug>` links inside content point at the translated slug in a
 * secondary locale. Only fetched when the site serves more than one language.
 */
async function pageLinks(sf: Storefront): Promise<Record<string, string> | undefined> {
  if (sf.locales.length < 2) return undefined;
  try {
    const sitemap = await sf.client.getSitemap();
    const out: Record<string, string> = {};
    for (const p of sitemap.pages) out[`page:${p.slug}`] = at(sf, `/${p.locales[sf.locale]?.slug ?? p.slug}`);
    return out;
  } catch (error) {
    console.warn("[storefront] page links failed", error);
    return undefined;
  }
}

export async function RenderView({
  sf,
  body,
  view = {},
  documentId,
  unattended = false,
}: {
  sf: Storefront;
  body: RenderDocument;
  view?: ViewContext;
  documentId?: string;
  /** Played on a screen nobody touches: no intro, cookie banner, chat, install sheet, forms or staff bar. */
  unattended?: boolean;
}) {
  const parts = pageParts(sf, body);
  const data = compose(body, parts);
  const [blockData, links, path] = await Promise.all([loadBlockData(sf, data, view), pageLinks(sf), logicalPath()]);
  const page = pageSettings(body.root?.props);
  const metadata: RenderMetadata = {
    site: {
      id: sf.site.id,
      type: sf.site.type as SiteType,
      capabilities: sf.site.capabilities as Capability[],
      name: sf.site.name,
      currency: sf.site.currency,
      locale: sf.locale,
      business: sf.business,
    },
    locale: sf.locale.split("-")[0],
    basePath: sf.basePath || undefined,
    path: at(sf, path),
    headerTone: page.headerTone,
    locales: sf.locales.length > 1 ? localeLinks(sf, path, view.paths) : undefined,
    links,
    theme: sf.theme,
    intro: !unattended,
    rememberMode: !unattended,
    data: view.article ? { ...blockData, article: toArticle(sf, view.article) } : blockData,
    ...(sf.assistant && !unattended ? { assistant: sf.assistant } : {}),
    ...(sf.booking && !unattended ? { booking: sf.booking } : {}),
    ...(sf.consent && !unattended ? { consent: { ...sf.consent, ga4: sf.ga4Id } } : {}),
    ...(sf.app && !unattended ? { app: { name: sf.app.name, shortName: sf.app.shortName, icon: appIconUrl(sf, "apple-180"), texts: sf.app.texts } } : {}),
  };
  return (
    <>
      <QuboRender registry={registry} data={data} metadata={metadata} />
      {sf.theme ? <DocumentFonts theme={sf.theme} data={Object.values(parts) as (DocumentData | null)[]} registry={registry} /> : null}
      {Object.entries(parts).map(([name, part]) => (
        <NodeStyles key={name} name={name} data={part as DocumentData | null} registry={registry} />
      ))}
      {unattended ? null : <FormEnhancer />}
      <SiteRuntime theme={runtimeTheme(sf.theme, page)} />
      {unattended ? null : <StaffBar siteId={sf.site.id} siteSlug={sf.site.slug} adminOrigin={adminOrigin(new URL(sf.origin).host)} documentId={documentId} />}
    </>
  );
}

/**
 * Page metadata. Title: `<page> | <site title>`, where the site title is the
 * Settings meta title (else the site name). The home page carries the site
 * title alone, or its own Studio title when one is set. Descriptions fall
 * back to the site description. Dev hosts are noindex.
 */
export async function viewMetadata(
  sf: Storefront | null,
  opts: {
    title?: string | null;
    description?: string | null;
    body?: RenderDocument | null;
    home?: boolean;
    paths?: Record<string, string>;
    /** Share image URL for this page; replaces the brand's default OG image. */
    image?: string | null;
  } = {},
): Promise<Metadata> {
  if (!sf) return { title: "No site on this host", robots: { index: false, follow: false } };
  // Canonical drops the query: filters/sorting/tracking params are the same page.
  const path = (await requestPath()).split("?")[0] ?? "/";
  // hreflang: this page in every served language, the primary one doubling as x-default.
  const links = sf.locales.length > 1 ? localeLinks(sf, await logicalPath(), opts.paths) : [];
  const languages = links.length
    ? Object.fromEntries([...links.map((l) => [l.locale, l.href]), ["x-default", links.find((l) => l.locale === sf.primaryLocale)?.href ?? "/"]])
    : undefined;
  const rootTitle = opts.body?.root?.props?.title;
  const suffix = siteTitle(sf);
  const own = opts.title || (typeof rootTitle === "string" && rootTitle) || "";
  const title = opts.home || !own || own === suffix || own === sf.site.name ? (own && own !== sf.site.name ? own : suffix) : `${own} | ${suffix}`;
  const description = plainText(opts.description, 300) ?? plainText(sf.seo.description, 300);
  const brand = sf.theme?.brand;
  const og = opts.image
    ? [{ url: opts.image, alt: own || sf.site.name }]
    : brand?.ogImage?.url
      ? [{ url: brand.ogImage.url, alt: brand.ogImage.alt || sf.site.name, width: brand.ogImage.width, height: brand.ogImage.height }]
      : undefined;
  return {
    title: { absolute: title },
    ...siteHead(sf),
    twitter: og ? { card: "summary_large_image" } : undefined,
    description,
    metadataBase: new URL(sf.origin),
    alternates: { canonical: path, languages },
    openGraph: { siteName: sf.site.name, title, description, url: path, locale: sf.locale.replace("-", "_"), type: "website", images: og },
    robots: sf.noindex ? { index: false, follow: false } : pageKinds[pageKind(opts.body?.root?.props?.kind)].index ? undefined : { index: false, follow: true },
  };
}
