import { assistantSettings } from "@qubo/ai";
import { db } from "@qubo/db/client";
import { organization, redirect, site, siteIntegration, siteSettings } from "@qubo/db/schema";
import { appSettings } from "@qubo/shared/app";
import { consentSettings } from "@qubo/shared/consent";
import { INTEGRATIONS, isIntegrationKind } from "@qubo/shared/integrations";
import { listKnowledge, listPages, saveKnowledge, type Scope } from "@qubo/studio";
import { eq } from "drizzle-orm";
import { readJson, readPage, readText, type Shell } from "./content";
import { CAPABILITIES } from "./document";
import type { MediaKit } from "./media";

export const LOCALE = "nl-BE";

type Manifest = { name: string; short_name: string; description: string; categories: string[]; shortcuts: { name: string; short_name: string; url: string }[] };

export async function writeBusiness(ids: { siteId: string; orgId: string }, shell: Shell) {
  const { business: b } = shell;
  await db
    .update(organization)
    .set({ legalName: b.legalName, companyNumber: b.companyNumber, vatNumber: b.vatNumber, addressLine1: b.line1, postalCode: b.postalCode, city: b.city, country: b.country, updatedAt: new Date() })
    .where(eq(organization.id, ids.orgId));
  await db.update(site).set({ capabilities: [...CAPABILITIES], updatedAt: new Date() }).where(eq(site.id, ids.siteId));
}

/** Runs after the pages exist: the app settings point at page ids. */
export async function writeSettings(scope: Scope, kit: MediaKit, shell: Shell) {
  const [home, manifest, persona, messages, pages] = await Promise.all([
    readPage("home"),
    readJson<Manifest>("manifest.json"),
    readText("assistant/prompt.md"),
    readJson<{ welcome: string }>("assistant/messages.json"),
    listPages(scope),
  ]);
  const pageId = (path: string) => {
    const row = pages.find((p) => p.slug === path.replace(/^\//, ""));
    if (!row) throw new Error(`No page ${path}`);
    return row.id;
  };
  const { business: b, consent: c } = shell;
  const values = {
    metaTitle: home.title,
    metaDescription: home.description,
    phone: b.phone,
    email: b.email,
    businessType: b.type,
    socialProfiles: b.social,
    openingHours: b.openingHours,
    maintenanceMode: false,
    app: appSettings({
      enabled: true,
      name: manifest.name,
      shortName: manifest.short_name,
      description: manifest.description,
      display: "standalone",
      orientation: "portrait",
      startPage: pageId("/pwa"),
      shortcuts: manifest.shortcuts.map((s) => ({ name: s.name, shortName: s.short_name, page: pageId(s.url) })),
      categories: manifest.categories,
      icon: kit.get("/icons/android-icon-192x192.png"),
      statusBar: "black-translucent",
    }),
    consent: consentSettings({
      enabled: true,
      categories: { functional: true, analytics: true, marketing: false },
      style: "card",
      position: "bottom-start",
      policyLink: { kind: "url", value: c.policy },
      texts: {
        [LOCALE]: {
          title: c.title,
          body: c.body,
          acceptAll: c.acceptAll,
          rejectAll: c.rejectAll,
          save: c.save,
          categoryLabels: { necessary: c.necessary[0], functional: c.functional[0], analytics: c.analytics[0] },
          categoryHelp: { necessary: c.necessary[1], functional: c.functional[1], analytics: c.analytics[1] },
        },
      },
    }),
    assistant: assistantSettings({ enabled: true, name: shell.chat.title, greeting: { [LOCALE]: messages.welcome }, persona: persona.trim() }),
    updatedAt: new Date(),
  };
  await db.insert(siteSettings).values({ siteId: scope.siteId, ...values }).onConflictDoUpdate({ target: siteSettings.siteId, set: values });
}

export async function writeIntegrations(scope: Scope, shell: Shell) {
  for (const [kind, raw] of Object.entries(shell.integrations)) {
    if (!isIntegrationKind(kind)) throw new Error(`Unknown integration "${kind}"`);
    const config = INTEGRATIONS[kind].config.parse(raw);
    const values = { config, updatedAt: new Date(), updatedById: scope.userId ?? null };
    await db.insert(siteIntegration).values({ siteId: scope.siteId, kind, ...values }).onConflictDoUpdate({ target: [siteIntegration.siteId, siteIntegration.kind], set: values });
  }
}

export async function writeRedirects(scope: Scope, shell: Shell) {
  for (const [fromPath, toPath] of Object.entries(shell.redirects))
    await db.insert(redirect).values({ siteId: scope.siteId, fromPath, toPath, statusCode: 301 }).onConflictDoUpdate({ target: [redirect.siteId, redirect.fromPath], set: { toPath, statusCode: 301 } });
}

/** One entry per `## ` chapter, so an answer gets the chapter it needs and not the whole file. */
export async function writeKnowledge(scope: Scope) {
  const chapters = (await readText("assistant/knowledge.md")).split(/^## /m).slice(1);
  const existing = await listKnowledge(scope.siteId);
  for (const chapter of chapters) {
    const [heading = "", ...lines] = chapter.split("\n");
    const title = heading.trim();
    await saveKnowledge(scope, { id: existing.find((e) => e.title === title && !e.sourceRef)?.id, locale: LOCALE, title, body: lines.join("\n") });
  }
  return chapters.length;
}
