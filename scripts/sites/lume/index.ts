/**
 * Lumé Laser: builds the organisation, site, theme, media, shell and settings
 * from code. Safe to run again; see README.md in this folder.
 */
import { db } from "@qubo/db/client";
import { organization, organizationMember, site, template, theme, user } from "@qubo/db/schema";
import type { DocumentData } from "@qubo/blocks";
import {
  createOrganization,
  createPage,
  createScreen,
  createSite,
  ensureBlogTemplates,
  ensureSectionGroup,
  forceSaveDraft,
  getTheme,
  listPages,
  listScreens,
  notifyRevalidate,
  publish,
  publishTheme,
  saveThemeDraft,
  updatePage,
  updateScreen,
  type Scope,
} from "@qubo/studio";
import { and, eq, isNull } from "drizzle-orm";
import { readJson, readPage, readShell } from "./content";
import { importMedia } from "./media";
import { builders, PAGES, placeholder, SCREEN_PAGE, TEMPLATES } from "./pages";
import { writePosts } from "./posts";
import { footerDocument, headerDocument, overlayDocument } from "./shell";
import { LOCALE, writeBusiness, writeIntegrations, writeKnowledge, writeRedirects, writeSettings } from "./settings";
import { filledTheme } from "./theme";

const SLUG = process.env.LUME_SITE_SLUG || "lume-laser";
const SCREEN_NAME = "Clinic TV";
const LABEL = "Lumé build";
/** `--only home,faq,posts`: media and these documents, nothing else. */
const only = process.argv.includes("--only") ? (process.argv[process.argv.indexOf("--only") + 1] ?? "").split(",").filter(Boolean) : null;
const wanted = (slug: string) => !only || only.includes(slug);

/** Publishes only when something changed, so a rerun adds no revisions. */
async function writeDocument(scope: Scope, id: string, name: string, data: DocumentData) {
  const { hasUnpublishedChanges } = await forceSaveDraft(scope, { id, data });
  if (hasUnpublishedChanges) await publish(scope, { id, label: LABEL });
  console.log(`  ${hasUnpublishedChanges ? "published" : "unchanged"} ${name}`);
}

async function ensureSite(ownerEmail: string, name: string, organizationName: string) {
  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.email, ownerEmail)).limit(1);
  if (!owner) throw new Error(`No user ${ownerEmail}`);
  const [found] = await db.select().from(site).where(eq(site.slug, SLUG)).limit(1);
  if (found) return { siteId: found.id, orgId: found.organizationId, userId: owner.id };

  const [org] = await db
    .select({ id: organization.id })
    .from(organization)
    .innerJoin(organizationMember, eq(organizationMember.organizationId, organization.id))
    .where(and(eq(organization.name, organizationName), eq(organizationMember.userId, owner.id)))
    .limit(1);
  const orgId = org?.id ?? (await createOrganization({ name: organizationName, userId: owner.id })).id;
  const created = await createSite({ organizationId: orgId, name, type: "business", locale: LOCALE, userId: owner.id });
  if (created.slug !== SLUG) throw new Error(`The site got the slug "${created.slug}" and not "${SLUG}"`);
  console.log(`  created site ${created.slug}`);
  return { siteId: created.id, orgId, userId: owner.id };
}

async function writeTheme(scope: Scope, data: ReturnType<typeof filledTheme>) {
  const [row] = await db.select({ id: theme.id }).from(theme).where(and(eq(theme.siteId, scope.siteId), eq(theme.isActive, true))).limit(1);
  if (!row) throw new Error("The site has no active theme");
  const { draftVersion } = await getTheme(scope, row.id);
  await saveThemeDraft(scope, { id: row.id, data, baseVersion: draftVersion });
  const { hasUnpublishedChanges } = await getTheme(scope, row.id);
  if (hasUnpublishedChanges) await publishTheme(scope, { id: row.id, label: LABEL });
  console.log(`  ${hasUnpublishedChanges ? "published" : "unchanged"} theme`);
}

/** The TV in the clinic, as the site's default screen: it plays at `/screen` and at its own address. */
async function writeScreen(scope: Scope, documentId: string) {
  const screens = await listScreens(scope);
  const row = screens.find((s) => s.name === SCREEN_NAME) ?? (await createScreen(scope, { name: SCREEN_NAME, orientation: "landscape", documentId }, null));
  if (row.documentId !== documentId || !row.isDefault) await updateScreen(scope, row.id, { documentId, isDefault: true });
}

async function main() {
  const ownerEmail = process.env.LUME_OWNER_EMAIL || process.argv.slice(2).find((a) => a.includes("@"));
  if (!ownerEmail) throw new Error("Pass the owner's e-mail address, or set LUME_OWNER_EMAIL");
  const shell = await readShell();
  const ids = await ensureSite(ownerEmail, shell.siteName, shell.organizationName);
  const scope: Scope = { siteId: ids.siteId, userId: ids.userId };
  console.log(`${LABEL} on ${SLUG} (${ids.siteId})`);

  if (!only) await writeBusiness(ids, shell);
  await ensureBlogTemplates({ ...scope, userId: ids.userId });
  const kit = await importMedia(ids);
  console.log(`  media: ${(kit.bytes / 1e6).toFixed(1)} MB, ${kit.added} new files, fonts ${kit.fonts.map((f) => `${f.family} (${f.files.length})`).join(", ")}`);
  if (!only) await writeTheme(scope, filledTheme(kit, shell));

  if (wanted("posts")) console.log(`  ${await writePosts(scope, kit)} posts written`);

  const templates = await db.select({ kind: template.resourceKind, documentId: template.documentId }).from(template).where(eq(template.siteId, ids.siteId));
  for (const kind of TEMPLATES.filter(wanted)) {
    const row = templates.find((t) => t.kind === kind);
    if (!row) throw new Error(`The site has no ${kind} template`);
    await writeDocument(scope, row.documentId, kind, await builders[kind]!(kit));
  }

  let existing = await listPages(scope);
  for (const slug of PAGES.filter(wanted)) {
    const { title: metaTitle, description: metaDescription } = await readPage(slug === SCREEN_PAGE ? "screen" : slug);
    const title = shell.nav.find((n) => n.page === slug)?.label ?? shell.siteName;
    const row = existing.find((p) => p.slug === slug);
    const build = builders[slug];
    if (row) {
      await updatePage(scope, row.id, { metaTitle, metaDescription });
      if (build) await writeDocument(scope, row.documentId!, `/${slug}`, await build(kit));
    } else {
      const page = await createPage(scope, { title, slug, metaTitle, metaDescription, data: build ? await build(kit) : placeholder(slug, title) });
      await publish(scope, { id: page.documentId!, label: LABEL });
      console.log(`  created /${slug}`);
    }
  }

  if (wanted(SCREEN_PAGE)) {
    existing = await listPages(scope);
    await writeScreen(scope, existing.find((p) => p.slug === SCREEN_PAGE)!.documentId!);
  }

  if (only) {
    await notifyRevalidate(SLUG, []).catch((e: Error) => console.warn("  revalidate skipped:", e.message));
    console.log("done");
    return;
  }

  const chat = await readJson<{ welcome: string; suggestions: string[] }>("assistant/messages.json");
  const groups = { header: headerDocument(kit, shell), footer: footerDocument(shell), overlay: overlayDocument(shell, chat) } as const;
  for (const kind of ["header", "footer", "overlay"] as const) await writeDocument(scope, await ensureSectionGroup({ ...scope, userId: ids.userId }, kind), kind, groups[kind]);

  await writeSettings(scope, kit, shell);
  await writeIntegrations(scope, shell);
  await writeRedirects(scope, shell);
  console.log(`  settings, ${await writeKnowledge(scope)} knowledge entries`);

  if (process.argv.includes("--publish")) await db.update(site).set({ publishedAt: new Date() }).where(and(eq(site.id, ids.siteId), isNull(site.publishedAt)));

  await notifyRevalidate(SLUG, []).catch((e: Error) => console.warn("  revalidate skipped:", e.message));
  console.log("done");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
