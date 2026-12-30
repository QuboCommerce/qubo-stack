import { createPreviewToken, getPost, NotFoundError } from "@qubo/studio";
import { localizePath } from "@qubo/shared/locale-url";
import { notFound, redirect } from "next/navigation";
import { requireSite } from "@/lib/admin";

/** Opens the post on the site. A draft gets a preview token made at click time, so the link never goes stale. */
export async function GET(_req: Request, { params }: { params: Promise<{ site: string; id: string }> }) {
  const { site: slug, id } = await params;
  const { site, siteId } = await requireSite(slug, "read");
  if (!site.url || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const post = await getPost({ siteId }, id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const url = new URL(localizePath(`/blog/${post.slug}`, post.locale, site.locale), site.url);
  if (post.status !== "PUBLISHED") url.searchParams.set("preview", createPreviewToken({ siteId, documentId: post.id }));
  redirect(url.toString());
}
