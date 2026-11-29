import { localeHref } from "@/lib/site";
import { pageParam, templateRoute } from "@/lib/template-page";

const route = templateRoute("search", {
  noindex: true,
  view: (search) => {
    const q = Array.isArray(search.q) ? search.q[0] : search.q;
    return { query: q?.trim().slice(0, 100) || undefined, page: pageParam(search) };
  },
  title: (view) => view.query && `“${view.query}”`,
  // A search that is exactly one product's reference goes straight to that product.
  redirectTo: async (sf, view) => {
    if (!view.query || (view.page ?? 1) > 1) return undefined;
    const { exact } = await sf.client.getProducts({ query: view.query, limit: 1 }).catch(() => ({ exact: undefined }));
    return exact ? localeHref(sf, sf.locale, `/products/${encodeURIComponent(exact)}`) : undefined;
  },
});
export const generateMetadata = route.generateMetadata;
export default route.Page;
