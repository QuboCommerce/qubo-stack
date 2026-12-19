import "server-only";

import { db } from "@qubo/db/client";
import { organization, organizationMember, site, siteDomain, user } from "@qubo/db/schema";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getTranslations } from "next-intl/server";
import { siteUrl } from "@qubo/shared/site-url";
import { access } from "@qubo/portal-client";
import { auth } from "@/lib/auth";
import { touchActivity } from "@/lib/sessions";

export const requireUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [authorizedUser] = await db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role, image: user.image })
    .from(user)
    .where(and(eq(user.id, session.user.id), inArray(user.role, ["ADMIN", "STAFF"])))
    .limit(1);

  if (!authorizedUser) redirect("/sign-in?error=forbidden");
  void touchActivity(session.session.id);
  return { ...authorizedUser, sessionId: session.session.id };
});

/** Every site the user can reach through an organization membership. */
export const getUserSites = cache(async () => {
  const currentUser = await requireUser();
  const [rows, licence] = await Promise.all([db
    .select({
      id: site.id,
      slug: site.slug,
      name: site.name,
      type: site.type,
      capabilities: site.capabilities,
      currency: site.currency,
      description: site.description,
      locale: site.locale,
      logo: site.logo,
      organizationId: site.organizationId,
      organizationName: organization.name,
      publishedAt: site.publishedAt,
      memberRole: organizationMember.role,
    })
    .from(organizationMember)
    .innerJoin(site, eq(site.organizationId, organizationMember.organizationId))
    .innerJoin(organization, eq(organization.id, site.organizationId))
    .where(and(eq(organizationMember.userId, currentUser.id), isNull(site.deletedAt)))
    .orderBy(asc(organization.createdAt), asc(site.name)), getAccess()]);

  const domains = rows.length
    ? await db
        .select({ siteId: siteDomain.siteId, hostname: siteDomain.hostname, isPrimary: siteDomain.isPrimary, verifiedAt: siteDomain.verifiedAt })
        .from(siteDomain)
        .where(inArray(siteDomain.siteId, rows.map((r) => r.id)))
    : [];
  return rows.map((r) => {
    const own = domains.filter((d) => d.siteId === r.id);
    return {
      ...r,
      /** Outside the instance's plan: storefront stays live, admin is read-only (see requireSite). */
      locked: licence.lockedSiteIds.has(r.id),
      /** Primary domain as configured (may be unverified); for display only. */
      domain: own.find((d) => d.isPrimary)?.hostname ?? null,
      /** Where "View site" goes; null until the site has a reachable host. Never build this by hand. */
      url: siteUrl({ slug: r.slug, domains: own.map((d) => ({ hostname: d.hostname, isPrimary: d.isPrimary, verified: d.verifiedAt != null })) }),
    };
  });
});

export type AdminSite = Awaited<ReturnType<typeof getUserSites>>[number];

/** Plan usage and locks for this instance, once per request; operators and dev mode bypass. */
export const getAccess = cache(async () => access({ email: (await requireUser()).email }));

/**
 * What an action does: "content" (the default: pages, catalogue, settings) is refused on a
 * read-only site; "ops" (orders, stock, inbox) and "read" (loaders, searches) stay open.
 */
export type WriteScope = "content" | "ops" | "read";

const resolveSite = cache(async (slug: string) => {
  const [currentUser, sites] = await Promise.all([requireUser(), getUserSites()]);
  const current = sites.find((s) => s.slug === slug);
  if (!current) notFound();
  return { user: currentUser, site: current, sites, siteId: current.id };
});

/**
 * Resolves the site from the URL segment; 404 if the user isn't a member.
 *
 * Sites outside the plan open read-only. This runs for every page, layout and server
 * action, so the write guard lives here: a server action (`next-action` header) on a
 * read-only site is sent to /locked unless it declares the "ops" scope (orders, stock,
 * inbox), which keeps working so the merchant's own customers are never affected.
 * Route handlers that write call `readOnlyResponse` themselves.
 */
export async function requireSite(slug: string, scope: WriteScope = "content") {
  const resolved = await resolveSite(slug);
  if (resolved.site.locked && scope === "content" && (await headers()).has("next-action")) await readOnlyRedirect(resolved.site.slug);
  return resolved;
}

/** Route handlers that write content answer this instead (their clients expect JSON). */
export async function readOnlyResponse(site: { locked: boolean }): Promise<Response | null> {
  if (!site.locked) return null;
  return Response.json({ error: (await getTranslations("studio.publishErrors"))("readOnly") }, { status: 402 });
}

/**
 * Next recognises a redirect by its digest, not its message. Actions that let it
 * through land on /locked; actions that catch errors and show `e.message` show this
 * sentence instead of "NEXT_REDIRECT".
 */
async function readOnlyRedirect(slug: string): Promise<never> {
  const message = (await getTranslations("studio.publishErrors"))("readOnly");
  try {
    redirect(`/locked?site=${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof Error) e.message = message;
    throw e;
  }
}

/** Server actions receive the site slug from a hidden `site` field. */
export async function requireSiteFromForm(formData: FormData, scope: WriteScope = "content") {
  const slug = formData.get("site");
  if (typeof slug !== "string" || !slug) throw new Error("Missing site.");
  return requireSite(slug, scope);
}
