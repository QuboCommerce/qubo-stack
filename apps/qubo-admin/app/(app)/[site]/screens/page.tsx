import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ExternalLink, Lock, Paintbrush, Tv } from "lucide-react";
import * as studio from "@qubo/studio";
import { EmptyState, Page, Panel, StatusDot } from "@/components/page";
import { AddScreenButton, ScreenMenu, type ScreenPageOption } from "@/components/screens/screen-dialogs";
import { AutoRefresh } from "@/components/settings/domains/auto-refresh";
import { CopyButton } from "@/components/settings/domains/dns-setup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAccess, requireSite } from "@/lib/admin";
import { getFormatters } from "@/lib/format-server";
import { screenLimitMessage } from "@/lib/screens";
import { studioHref } from "@/lib/view-meta";

export async function generateMetadata() {
  const t = await getTranslations("screens");
  return { title: t("title") };
}

export default async function ScreensPage({ params }: { params: Promise<{ site: string }> }) {
  const { site: slug } = await params;
  const { site, user } = await requireSite(slug);
  const scope: studio.Scope = { siteId: site.id, userId: user.id };
  const [t, { relativeTime }, access, screens, pages] = await Promise.all([
    getTranslations("screens"),
    getFormatters(),
    getAccess(),
    studio.listScreens(scope),
    studio.listPages(scope),
  ]);
  const quota = access.screens[site.id] ?? { used: screens.length, limit: null, canCreate: true };
  // `site.url` ends with a slash.
  const base = site.url?.replace(/\/$/, "");
  const reason = quota.canCreate ? undefined : await screenLimitMessage(access, quota.limit ?? 0);
  const usage =
    quota.limit === null
      ? t("usage.unlimited", { used: quota.used })
      : t(quota.used <= quota.limit ? "usage.within" : "usage.over", { used: quota.used, limit: quota.limit });
  // Pages made for a TV, plus whatever a screen already plays, so its settings never drop that choice.
  const inUse = new Set(screens.map((s) => s.documentId));
  const options: ScreenPageOption[] = pages.flatMap((p) => (p.documentId && (p.kind === "screen" || inUse.has(p.documentId)) ? [{ documentId: p.documentId, title: p.title }] : []));

  return (
    <Page title={t("title")} subtitle={t("subtitle")} actions={<AddScreenButton site={slug} pages={options} reason={reason} />}>
      <AutoRefresh everyMs={30_000} />
      <Panel title={screens.length || quota.limit !== null ? usage : undefined} description={reason} flush>
        {screens.length === 0 ? (
          <EmptyState icon={Tv} title={t("empty.title")} description={t("empty.description")} />
        ) : (
          <ul className="mt-1 divide-y border-t">
            {screens.map((s) => {
              const online = studio.screenOnline(s.lastSeenAt);
              const locked = access.lockedScreenIds.has(s.id);
              const url = base ? `${base}/screen/${s.token}` : null;
              return (
                <li key={s.id} className="space-y-2.5 px-4 py-4 sm:px-5" data-screen={s.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 truncate text-sm font-semibold">{s.name}</h3>
                    <Badge variant="outline" className="gap-1.5">
                      <StatusDot tone={online ? "success" : "muted"} /> {online ? t("online") : s.lastSeenAt ? t("offline") : t("never")}
                    </Badge>
                    {s.isDefault && <Badge variant="outline">{t("default")}</Badge>}
                    {locked && <Badge variant="outline" className="gap-1"><Lock className="size-3" /> {t("locked")}</Badge>}
                    <span className="ml-auto flex items-center gap-1">
                      {s.pageId && (
                        <Button variant="outline" size="sm" asChild>
                          <Link href={studioHref(slug, `page:${s.pageId}`)}><Paintbrush /> {t("editPage")}</Link>
                        </Button>
                      )}
                      <ScreenMenu site={slug} pages={options} locked={locked || site.locked} screen={{ id: s.id, name: s.name, orientation: s.orientation, documentId: s.documentId, isDefault: s.isDefault }} />
                    </span>
                  </div>
                  <p className="text-[13px] text-muted-foreground">
                    {[
                      s.pageTitle ?? t("noPage"),
                      t(s.orientation),
                      s.lastSeenAt && t("lastSeen", { time: relativeTime(s.lastSeenAt) }),
                      s.lastSeenInfo && t("size", { width: String(s.lastSeenInfo.width), height: String(s.lastSeenInfo.height) }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {s.documentId && !s.publishedAt && <p className="text-[13px] text-warning">{t("notPublished")}</p>}
                  {locked && <p className="text-[13px] text-muted-foreground">{t("lockedHelp")}</p>}
                  {url ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex min-w-0 max-w-full items-center gap-1 rounded-lg border bg-muted/40 py-0.5 pl-3 pr-1">
                        <code className="min-w-0 truncate text-xs">{url}</code>
                        <CopyButton value={url} label={t("address", { name: s.name })} />
                      </span>
                      <Button variant="ghost" size="sm" asChild>
                        <a href={`${url}?preview=1`} target="_blank" rel="noreferrer"><ExternalLink /> {t("openPreview")}</a>
                      </Button>
                    </div>
                  ) : (
                    <p className="text-[13px] text-muted-foreground">{t("noAddress")}</p>
                  )}
                  {s.isDefault && base && <p className="text-xs text-muted-foreground">{t("defaultHelp", { url: `${base}/screen` })}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </Page>
  );
}
