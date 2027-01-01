import type { Metadata } from "next";
import { blogPaths, mainPostList } from "./posts";
import { RenderView, viewMetadata } from "./render";
import { getStorefront, hostFromParam, notFoundOrRedirect } from "./site";
import { hasCapability, pagedRobots } from "./template-page";

/** `?category=` of a request; a repeated one counts once. */
export const categoryParam = ({ category }: Record<string, string | string[] | undefined>) => (Array.isArray(category) ? category[0] : category) || undefined;

async function load(site: string, number: number, category?: string) {
  const sf = await getStorefront(hostFromParam(site));
  if (!sf || !hasCapability(sf, "blog") || !Number.isInteger(number) || number < 1) return { sf, hit: null };
  const tpl = await sf.client.getTemplate("blog");
  if (!tpl) return { sf, hit: null };
  const posts = await mainPostList(sf, tpl.data, number, category);
  return { sf, hit: posts || number === 1 ? { sf, tpl, posts: posts ?? undefined } : null };
}

/** `/blog` and `/blog/page/N`: the site's blog template, with page N of its main post list. */
export async function blogMetadata(site: string, number: number, category?: string): Promise<Metadata> {
  const { hit } = await load(site, number, category);
  if (!hit) return {};
  const own = hit.tpl.data.root?.props?.title;
  const meta = await viewMetadata(hit.sf, { body: hit.tpl.data, title: typeof own === "string" && own ? own : "Blog" });
  if (hit.posts?.category) return { ...meta, robots: { index: false, follow: true } };
  if (number === 1) return meta;
  return pagedRobots({ ...meta, alternates: { ...meta.alternates, languages: undefined } }, number);
}

export async function BlogPage({ site, number, category }: { site: string; number: number; category?: string }) {
  const { sf, hit } = await load(site, number, category);
  if (!hit) return notFoundOrRedirect(sf);
  return <RenderView sf={hit.sf} body={hit.tpl.data} view={{ posts: hit.posts, paths: number > 1 ? blogPaths(hit.sf) : undefined }} documentId={hit.tpl.documentId} />;
}
