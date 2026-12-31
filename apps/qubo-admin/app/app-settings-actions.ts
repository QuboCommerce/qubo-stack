"use server";

import { db } from "@qubo/db/client";
import { page, siteSettings } from "@qubo/db/schema";
import { APP_TEXT_MAX, appSettings } from "@qubo/shared/app";
import { notifyRevalidate } from "@qubo/studio";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { canManage } from "@/components/settings/read-only-note";
import type { ActionState } from "@/lib/action-state";
import { requireSiteFromForm } from "@/lib/admin";
import { appFromForm, appSpec, appValues } from "@/lib/app-form";
import { emitEntity } from "@/lib/events";
import { RACE, reconcile, unchangedSince } from "@/lib/merge-server";
import { getLocales } from "@/lib/queries";

/** Settings > App: the site as an installable app. */
export async function saveAppSettingsAction(_prev: ActionState, submitted: FormData): Promise<ActionState> {
  const { siteId, site } = await requireSiteFromForm(submitted);
  const t = await getTranslations("settings");
  if (!canManage(site.memberRole)) return { error: t("actions.noPermission") };
  try {
    const [row, localeRows, pages] = await Promise.all([
      db.query.siteSettings.findFirst({ where: eq(siteSettings.siteId, siteId), columns: { app: true, updatedAt: true } }),
      getLocales(siteId),
      db.select({ id: page.id, title: page.title }).from(page).where(eq(page.siteId, siteId)),
    ]);
    const locales = localeRows.length ? localeRows.map((l) => l.locale) : [site.locale];
    const titles = new Map(pages.map((p) => [p.id, p.title]));
    const current = appSettings(row?.app);
    const r = await reconcile(submitted, appSpec(await getTranslations("settings.app"), locales, titles), appValues(current, locales), { siteId, table: "site_settings", id: siteId });
    if ("conflict" in r) return { conflict: r.conflict };
    if ([...r.formData].some(([name, v]) => name.startsWith("text_") && typeof v === "string" && v.trim().length > APP_TEXT_MAX)) return { error: t("app.tooLong", { max: APP_TEXT_MAX }) };

    const values = { app: appFromForm(r.formData, locales, current, titles), updatedAt: new Date() };
    const saved = row
      ? await db
          .update(siteSettings)
          .set(values)
          .where(and(eq(siteSettings.siteId, siteId), unchangedSince(siteSettings.updatedAt, row.updatedAt)))
          .returning({ id: siteSettings.id })
      : await db.insert(siteSettings).values({ siteId, ...values }).onConflictDoNothing().returning({ id: siteSettings.id });
    if (!saved.length) return { error: RACE };
    await emitEntity(siteId, "site_settings", siteId);
    // Every page links the manifest and carries the install sheet through its cached layout.
    await notifyRevalidate(site.slug, []);
    revalidatePath(`/${site.slug}`, "layout");
    return { ok: true, at: Date.now() };
  } catch (e) {
    console.error("[app-settings] save failed", e);
    return { error: t("actions.generic") };
  }
}
