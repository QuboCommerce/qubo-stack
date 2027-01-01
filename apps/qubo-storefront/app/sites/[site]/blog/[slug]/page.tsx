import type { Metadata } from "next";
import { JsonLd } from "@qubo/blocks";
import { QuboApiError } from "@qubo/storefront";
import { blogPaths } from "@/lib/posts";
import { RenderView, viewMetadata } from "@/lib/render";
import { articleLd, breadcrumbLd } from "@/lib/seo";
import { draftClient, getStorefront, hostFromParam, notFoundOrRedirect } from "@/lib/site";
import { hasCapability } from "@/lib/template-page";

type Props = { params: Promise<{ site: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load({ params, searchParams }: Props) {
  const { site, slug } = await params;
  const sf = await getStorefront(hostFromParam(site));
  if (!sf || !hasCapability(sf, "blog")) return { sf, hit: null };
  const { preview } = await searchParams;
  const token = typeof preview === "string" && preview ? preview : undefined;
  const [post, tpl] = await Promise.all([
    (token ? draftClient(sf) : sf.client).getPost(decodeURIComponent(slug), { preview: token }).catch((e) => {
      // An expired or foreign preview link shows what everyone else gets.
      if (token && e instanceof QuboApiError && e.status === 403) return null;
      throw e;
    }),
    sf.client.getTemplate("article"),
  ]);
  return { sf, hit: post && tpl ? { sf, tpl, post } : null };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { hit } = await load(props);
  if (!hit) return {};
  const { sf, tpl, post } = hit;
  const meta = await viewMetadata(sf, {
    title: post.metaTitle || post.title,
    description: post.metaDescription || post.excerpt || post.bodyHtml,
    body: tpl.data,
  });
  const cover = post.cover;
  return {
    ...meta,
    alternates: { ...meta.alternates, languages: undefined },
    ...(cover ? { twitter: { card: "summary_large_image" } } : {}),
    openGraph: {
      ...meta.openGraph,
      type: "article",
      publishedTime: post.publishedAt ?? undefined,
      modifiedTime: post.updatedAt,
      section: post.categories[0]?.name,
      tags: post.tags,
      ...(cover ? { images: [{ url: cover.url, alt: cover.alt || post.title, width: cover.width ?? undefined, height: cover.height ?? undefined }] } : {}),
    },
    ...(post.status === "PUBLISHED" ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function PostPage(props: Props) {
  const { sf, hit } = await load(props);
  if (!hit) return notFoundOrRedirect(sf);
  const { tpl, post } = hit;
  const crumbs = [
    { name: "Blog", path: "/blog" },
    { name: post.title, path: `/blog/${encodeURIComponent(post.slug)}` },
  ];
  return (
    <>
      <RenderView sf={hit.sf} body={tpl.data} view={{ article: post, paths: blogPaths(hit.sf) }} documentId={tpl.documentId} />
      <JsonLd data={[articleLd(hit.sf, post), breadcrumbLd(hit.sf, crumbs)]} />
    </>
  );
}
