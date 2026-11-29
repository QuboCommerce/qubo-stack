import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { TemplateKind } from "@qubo/storefront";
import { RenderView, viewMetadata, type ViewContext } from "./render";
import { getStorefront, hostFromParam, type Storefront } from "./site";

type Params = Promise<{ site: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Props = { params: Params; searchParams: SearchParams };

/** `?page=N` as a whole page number from 1; anything else is page 1. */
export function pageParam(search: Awaited<SearchParams>): number {
  const raw = Array.isArray(search.page) ? search.page[0] : search.page;
  const n = Number(raw);
  return Number.isInteger(n) && n > 1 ? Math.min(n, 10_000) : 1;
}

/** Page 2 and on of a listing: crawlers follow the links but index only page 1. */
export const pagedRobots = (meta: Metadata, page: number | undefined): Metadata =>
  page && page > 1 && !meta.robots ? { ...meta, robots: { index: false, follow: true } } : meta;

export const hasCapability = (sf: Storefront, capability: string) => sf.site.capabilities.includes(capability);

/**
 * A route whose body is simply the site's template for `kind`. Routes for a
 * capability the site lacks (e.g. /cart without commerce) are 404s.
 */
export function templateRoute(
  kind: TemplateKind,
  opts: {
    requires?: string;
    noindex?: boolean;
    view?: (search: Awaited<SearchParams>) => ViewContext;
    title?: (view: ViewContext) => string | undefined;
    /** A path to send the visitor to instead of rendering, e.g. the product an exact search names. */
    redirectTo?: (sf: Storefront, view: ViewContext) => Promise<string | undefined>;
  } = {},
) {
  async function load({ params, searchParams }: Props) {
    const sf = await getStorefront(hostFromParam((await params).site));
    if (sf && opts.requires && !hasCapability(sf, opts.requires)) return { sf, tpl: null, view: {} };
    const view = opts.view ? opts.view(await searchParams) : {};
    const tpl = sf ? await sf.client.getTemplate(kind) : null;
    return { sf, tpl, view };
  }
  return {
    async generateMetadata(props: Props): Promise<Metadata> {
      const { sf, tpl, view } = await load(props);
      const meta = await viewMetadata(sf, { body: tpl?.data, title: opts.title?.(view), home: kind === "home" });
      return opts.noindex ? { ...meta, robots: { index: false, follow: true } } : pagedRobots(meta, view.page);
    },
    async Page(props: Props) {
      const { sf, tpl, view } = await load(props);
      if (!sf || !tpl) notFound();
      const to = opts.redirectTo ? await opts.redirectTo(sf, view) : undefined;
      if (to) redirect(to);
      return <RenderView sf={sf} body={tpl.data} view={view} documentId={tpl.documentId} />;
    },
  };
}
