/**
 * Creating organisations and sites. A site is born complete: capabilities,
 * locales, every template of its preset (published), header, footer and
 * overlay groups, an active theme and a contact form, so the storefront renders
 * on the first request and Studio has something to edit.
 */
import { db } from "@qubo/db/client";
import { document, documentRevision, form, organization, organizationMember, sectionGroup, site, siteLocale, siteSettings, template, theme } from "@qubo/db/schema";
import { registry } from "@qubo/blocks";
import type { SiteType } from "@qubo/blocks/core";
import { blogTemplates, siteTypePresets, templateStarter } from "@qubo/blocks/presets";
import { builtInThemes, diagnoseTheme } from "@qubo/stylekit";
import { and, eq, inArray, like, or } from "drizzle-orm";
import type { Scope } from "./db";
import { ValidationError } from "./errors";
import type { SectionGroupKind } from "./views";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const SITE_LOCALES = ["fr-BE", "nl-BE", "en", "de", "fr", "nl"] as const;

/** First theme a site gets, by what it's for. Easy to swap in Studio. */
const themeForType: Record<SiteType, keyof typeof builtInThemes> = {
  store: "smossie",
  services: "lume",
  business: "hm-froid",
  editorial: "lume",
  custom: "smossie",
};

export function slugify(raw: string, max = 48) {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max);
}

/** `name`, then `name-2`, `name-3`... among the slugs already taken. */
export function uniqueSlug(base: string, taken: Iterable<string>) {
  const set = new Set(taken);
  const root = base || "site";
  if (!set.has(root)) return root;
  for (let i = 2; ; i++) if (!set.has(`${root}-${i}`)) return `${root}-${i}`;
}

async function freeSlug(tx: Tx, table: typeof site | typeof organization, base: string) {
  const rows = await tx
    .select({ slug: table.slug })
    .from(table)
    .where(or(eq(table.slug, base), like(table.slug, `${base}-%`)));
  return uniqueSlug(base, rows.map((r) => r.slug));
}

export async function createOrganization(input: { name: string; legalName?: string | null; companyNumber?: string | null; userId: string }) {
  const name = input.name.trim();
  if (name.length < 2) throw new ValidationError([{ path: "name", message: "Give the organisation a name." }]);
  return db.transaction(async (tx) => {
    const slug = await freeSlug(tx, organization, slugify(name));
    const [org] = await tx
      .insert(organization)
      .values({ name, slug, legalName: input.legalName?.trim() || null, companyNumber: input.companyNumber?.trim() || null })
      .returning({ id: organization.id, slug: organization.slug, name: organization.name });
    await tx.insert(organizationMember).values({ organizationId: org!.id, userId: input.userId, role: "OWNER" });
    return org!;
  });
}

async function publishedDocument(tx: Tx, siteId: string, kind: "template" | "section_group", data: unknown, userId?: string) {
  const [doc] = await tx
    .insert(document)
    .values({ siteId, kind, draftData: data, publishedData: data, publishedAt: new Date(), updatedById: userId })
    .returning({ id: document.id });
  const [rev] = await tx
    .insert(documentRevision)
    .values({ documentId: doc!.id, version: 1, kind: "publish", data, label: "Initial" })
    .returning({ id: documentRevision.id });
  await tx.update(document).set({ publishedRevisionId: rev!.id }).where(eq(document.id, doc!.id));
  return doc!.id;
}

async function insertSectionGroup(tx: Tx, siteId: string, kind: SectionGroupKind, userId: string) {
  const documentId = await publishedDocument(tx, siteId, "section_group", { root: { props: {} }, content: [] }, userId);
  await tx.insert(sectionGroup).values({ siteId, kind, documentId });
  return documentId;
}

/** The document of a section group, created empty when the site predates that group. */
export async function ensureSectionGroup(scope: Scope & { userId: string }, kind: SectionGroupKind): Promise<string> {
  return db.transaction(async (tx) => {
    // Serialises two people opening it at once.
    await tx.select({ id: site.id }).from(site).where(eq(site.id, scope.siteId)).for("update");
    const [row] = await tx
      .select({ documentId: sectionGroup.documentId })
      .from(sectionGroup)
      .where(and(eq(sectionGroup.siteId, scope.siteId), eq(sectionGroup.kind, kind)));
    return row?.documentId ?? insertSectionGroup(tx, scope.siteId, kind, scope.userId);
  });
}

/**
 * The blog page and post templates of a site that has the blog, created when
 * missing: a site can switch the blog on long after it was made. True when
 * something was created, so the caller can refresh the storefront.
 */
export async function ensureBlogTemplates(scope: Scope): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Serialises the storefront and the Studio asking at once.
    const [row] = await tx.select({ locale: site.locale, capabilities: site.capabilities }).from(site).where(eq(site.id, scope.siteId)).for("update");
    if (!row?.capabilities.includes("blog")) return false;
    const existing = await tx
      .select({ kind: template.resourceKind })
      .from(template)
      .where(and(eq(template.siteId, scope.siteId), eq(template.handle, "default"), inArray(template.resourceKind, blogTemplates.map((t) => t.kind))));
    const missing = blogTemplates.filter((t) => !existing.some((e) => e.kind === t.kind));
    for (const t of missing) {
      const documentId = await publishedDocument(tx, scope.siteId, "template", templateStarter(t.kind, registry, row.locale), scope.userId ?? undefined);
      await tx.insert(template).values({ siteId: scope.siteId, resourceKind: t.kind, name: t.name, documentId });
    }
    return missing.length > 0;
  });
}

export async function createSite(input: { organizationId: string; name: string; type: SiteType; locale: string; currency?: string; userId: string }) {
  const name = input.name.trim();
  if (name.length < 2) throw new ValidationError([{ path: "name", message: "Give the site a name." }]);
  const preset = siteTypePresets[input.type];
  if (!preset) throw new ValidationError([{ path: "type", message: "Pick what the site is for." }]);
  if (!(SITE_LOCALES as readonly string[]).includes(input.locale)) throw new ValidationError([{ path: "locale", message: "Pick a language." }]);
  const themeInput = builtInThemes[themeForType[input.type]] ?? builtInThemes.smossie!;

  return db.transaction(async (tx) => {
    const slug = await freeSlug(tx, site, slugify(name));
    const [row] = await tx
      .insert(site)
      .values({
        organizationId: input.organizationId,
        name,
        slug,
        type: input.type,
        capabilities: preset.capabilities,
        ownerId: input.userId,
        currency: input.currency ?? "EUR",
        locale: input.locale,
      })
      .returning({ id: site.id, slug: site.slug, name: site.name });
    const siteId = row!.id;
    await tx.insert(siteSettings).values({ siteId });
    await tx.insert(siteLocale).values({ siteId, locale: input.locale, isPrimary: true, isPublished: true });
    for (const t of preset.templates) {
      const documentId = await publishedDocument(tx, siteId, "template", templateStarter(t.kind, registry, input.locale), input.userId);
      await tx.insert(template).values({ siteId, resourceKind: t.kind, name: t.name, isSystem: !!t.isSystem, documentId });
    }
    for (const kind of ["header", "footer", "overlay"] as const) await insertSectionGroup(tx, siteId, kind, input.userId);
    const report = diagnoseTheme(themeInput);
    await tx.insert(theme).values({
      siteId,
      name: themeInput.name,
      isActive: true,
      draft: themeInput,
      published: themeInput,
      publishedAt: new Date(),
      health: report.health,
      richness: report.richness.tier,
    });
    await tx.insert(form).values({ siteId, key: "contact", name: "Contact" });
    return row!;
  });
}
