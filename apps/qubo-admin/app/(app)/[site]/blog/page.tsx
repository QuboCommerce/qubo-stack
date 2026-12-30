import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Newspaper, Plus } from "lucide-react";
import { listPosts, type PostStatus } from "@qubo/studio";
import { PostStatusBadge } from "@/components/blog/status-badge";
import { IndexToolbar, Pagination, td, th } from "@/components/index-table";
import { LiveRefresh } from "@/components/live-events";
import { EmptyState, Page, Panel } from "@/components/page";
import { RowPresence } from "@/components/presence";
import { ProductThumb } from "@/components/products/product-thumb";
import { Button } from "@/components/ui/button";
import { requireSite } from "@/lib/admin";
import { localeName } from "@/lib/format";
import { postCounts } from "@/lib/posts";
import { getLocales } from "@/lib/queries";
import { cn } from "@qubo/shared/utils";

const PER_PAGE = 25;
const STATUSES: Record<string, PostStatus[]> = { all: ["DRAFT", "PUBLISHED"], published: ["PUBLISHED"], draft: ["DRAFT"] };

export async function generateMetadata() {
  const t = await getTranslations("blog");
  return { title: t("title") };
}

export default async function BlogPage({ params, searchParams }: { params: Promise<{ site: string }>; searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const [{ site: slug }, sp] = await Promise.all([params, searchParams]);
  const { site, siteId, user } = await requireSite(slug, "read");
  if (!(site.capabilities ?? []).includes("blog")) notFound();
  const status = sp.status === "published" || sp.status === "draft" ? sp.status : "all";
  const [t, format, uiLocale, locales, counts, result] = await Promise.all([
    getTranslations("blog"),
    getFormatter(),
    getLocale(),
    getLocales(siteId),
    postCounts(siteId),
    listPosts(siteId, { status: STATUSES[status], search: sp.q, page: Number(sp.page) || 1, limit: PER_PAGE }),
  ]);
  const base = `/${site.slug}/blog`;
  const total = counts.published + counts.draft;
  const day = (d: Date) => format.dateTime(d, { day: "numeric", month: "short", year: "numeric" });
  const create = (
    <Button size="sm" className="flex-1 xs:flex-none" asChild>
      <Link href={`${base}/new`}>
        <Plus /> {t("list.create")}
      </Link>
    </Button>
  );

  return (
    <>
      <LiveRefresh siteId={siteId} userId={user.id} tables={["post"]} />
      <Page title={t("title")} width="wide" actions={total ? create : undefined}>
        {total === 0 ? (
          <Panel>
            <EmptyState icon={Newspaper} title={t("list.empty.title")} description={t("list.empty.description")} action={create} />
          </Panel>
        ) : (
          <Panel flush className="@container">
            <IndexToolbar
              basePath={base}
              active={status}
              q={sp.q}
              placeholder={t("list.search")}
              tabs={[
                { id: "all", label: t("list.tabs.all"), count: total },
                { id: "published", label: t("list.tabs.published"), count: counts.published },
                { id: "draft", label: t("list.tabs.draft"), count: counts.draft },
              ]}
            />
            {result.posts.length === 0 ? (
              <EmptyState icon={Newspaper} title={t("list.noResults.title")} description={t("list.noResults.description")} />
            ) : (
              <table className="w-full text-[13px]">
                <thead className="border-b bg-muted/40">
                  <tr>
                    <th className={cn(th, "w-full")}>{t("list.columns.post")}</th>
                    <th className={th}>{t("list.columns.status")}</th>
                    <th className={cn(th, "hidden @min-[56rem]:table-cell")}>{t("list.columns.categories")}</th>
                    {locales.length > 1 && <th className={cn(th, "hidden @min-[48rem]:table-cell")}>{t("list.columns.language")}</th>}
                    <th className={cn(th, "hidden @min-[36rem]:table-cell")}>{t("list.columns.published")}</th>
                    <th className={cn(th, "hidden @min-[72rem]:table-cell")}>{t("list.columns.updated")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {result.posts.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-accent/40">
                      <td className={cn(td, "w-full max-w-0")}>
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border">
                            <ProductThumb src={p.cover?.url} className="object-cover" />
                          </div>
                          <div className="min-w-0">
                            <Link href={`${base}/${p.id}`} className="line-clamp-2 font-medium hover:underline @min-[56rem]:line-clamp-1">
                              {p.title}
                            </Link>
                            <RowPresence path={`${base}/${p.id}`} className="mt-0.5 flex" />
                            <p className="truncate text-xs text-muted-foreground">
                              {[p.slug, p.readingMinutes ? t("list.readingTime", { minutes: p.readingMinutes }) : null].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className={td}>
                        <PostStatusBadge live={p.status === "PUBLISHED"} />
                      </td>
                      <td className={cn(td, "hidden max-w-60 truncate text-muted-foreground @min-[56rem]:table-cell")}>{p.categories.map((c) => c.name).join(", ")}</td>
                      {locales.length > 1 && <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground @min-[48rem]:table-cell")}>{localeName(p.locale, uiLocale)}</td>}
                      <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground @min-[36rem]:table-cell")}>
                        {p.status === "PUBLISHED" && p.publishedAt ? day(p.publishedAt) : t("list.notPublished")}
                      </td>
                      <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground @min-[72rem]:table-cell")}>{format.relativeTime(p.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {result.total > PER_PAGE && (
              <Pagination
                href={(n) => `${base}?${new URLSearchParams({ status, ...(sp.q ? { q: sp.q } : {}), page: String(n) })}`}
                page={result.page}
                perPage={PER_PAGE}
                total={result.total}
              />
            )}
          </Panel>
        )}
      </Page>
    </>
  );
}
