import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import { db } from "@qubo/db/client";
import { organization } from "@qubo/db/schema";
import { inArray } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { QuboMark, SiteAvatar } from "@/components/shell/qubo-mark";
import { Button } from "@/components/ui/button";
import { planKey } from "@/components/shell/labels";
import { getAccess, getUserSites } from "@/lib/admin";

export async function generateMetadata() {
  const t = await getTranslations("auth.locked");
  return { title: t("metaTitle") };
}

/**
 * Explains why a site outside the instance's plan is read-only. Linked from the
 * read-only banner, and where requireSite sends a refused write. The storefront
 * keeps serving visitors.
 */
export default async function Locked({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const { site: slug } = await searchParams;
  const [t, tShell] = await Promise.all([getTranslations("auth.locked"), getTranslations("shell")]);
  const [sites, licence] = await Promise.all([getUserSites(), getAccess()]);
  const locked = sites.find((s) => s.slug === slug);
  if (!locked) notFound();
  if (!locked.locked) redirect(`/${locked.slug}`);

  const open = sites.filter((s) => !s.locked);
  const orgs = await db.select({ id: organization.id, name: organization.name }).from(organization).where(inArray(organization.id, [...new Set(sites.map((s) => s.organizationId))]));
  const orgName = (id: string) => orgs.find((o) => o.id === id)?.name ?? t("orgFallback");
  const orgLocked = licence.lockedOrgIds.has(locked.organizationId);
  const key = planKey(licence.entitlements.plan);
  const plan = key ? tShell(`plans.${key}`) : licence.entitlements.plan;
  const portalHref = open[0] ? `/${open[0].slug}/settings/portal` : null;

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <QuboMark className="mx-auto size-8" />
        <section className="rounded-2xl border bg-background p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="relative">
              <SiteAvatar name={locked.name} className="size-11 rounded-xl text-sm" />
              <span className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full border bg-background">
                <Lock className="size-3" strokeWidth={2.25} />
              </span>
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold">{locked.name}</p>
              <p className="truncate text-[13px] text-muted-foreground">{orgName(locked.organizationId)}</p>
            </div>
          </div>

          <h1 className="mt-5 text-lg font-semibold tracking-tight">
            {orgLocked ? t("orgTitle") : t("siteTitle")}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {t.rich("body", { plan, site: locked.name, b: (chunks) => <span className="font-medium text-foreground">{chunks}</span> })}
          </p>

          <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3 text-[13px]">
            <div><dt className="text-muted-foreground">{t("organisations")}</dt><dd className="font-medium">{licence.orgs.limit === null ? t("orgsUnlimited", { used: licence.orgs.used }) : t("orgsLimited", { used: licence.orgs.used, limit: licence.orgs.limit })}</dd></div>
            <div><dt className="text-muted-foreground">{t("sites")}</dt><dd className="font-medium">{licence.sites.limit === null ? t("sitesUnlimited", { used: licence.sites.used }) : t("sitesLimited", { used: licence.sites.used, limit: licence.sites.limit })}</dd></div>
          </dl>

          <div className="mt-5 grid gap-2">
            {portalHref && (
              <Button asChild className="w-full">
                <Link href={portalHref}>
                  {licence.entitlements.source === "unlinked" ? t("linkPortal") : t("upgrade")} <ArrowRight />
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" className="w-full">
              <Link href={`/${locked.slug}`}>{t("openReadOnly")}</Link>
            </Button>
          </div>
        </section>

        {open.length > 0 && (
          <section className="space-y-2">
            <p className="px-1 text-[13px] text-muted-foreground">{t("continueWith")}</p>
            <div className="divide-y rounded-2xl border bg-background">
              {open.map((s) => (
                <Link key={s.id} href={`/${s.slug}`} className="flex items-center gap-3 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-accent/40">
                  <SiteAvatar name={s.name} className="size-8 rounded-lg text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.name}</p>
                    <p className="truncate text-[13px] text-muted-foreground">{orgName(s.organizationId)}</p>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
