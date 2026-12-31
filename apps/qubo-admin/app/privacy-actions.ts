"use server";

import { db } from "@qubo/db/client";
import { page, siteSettings } from "@qubo/db/schema";
import { CONSENT_TEXT_MAX, consentSettings } from "@qubo/shared/consent";
import { notifyRevalidate } from "@qubo/studio";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { canManage } from "@/components/settings/read-only-note";
import type { ActionState } from "@/lib/action-state";
import { requireSiteFromForm } from "@/lib/admin";
import { consentFromForm, consentSpec, consentValues } from "@/lib/consent-form";
import { emitEntity } from "@/lib/events";
import { RACE, reconcile, unchangedSince } from "@/lib/merge-server";
import { getLocales } from "@/lib/queries";

/** Settings > Privacy: the cookie banner, what it asks for and what it says. */
export async function savePrivacyAction(_prev: ActionState, submitted: FormData): Promise<ActionState> {
  const { siteId, site } = await requireSiteFromForm(submitted);
  const t = await getTranslations("settings");
  if (!canManage(site.memberRole)) return { error: t("actions.noPermission") };
  try {
    const [row, localeRows, pages] = await Promise.all([
      db.query.siteSettings.findFirst({ where: eq(siteSettings.siteId, siteId), columns: { consent: true, updatedAt: true } }),
      getLocales(siteId),
      db.select({ slug: page.slug, title: page.title }).from(page).where(eq(page.siteId, siteId)),
    ]);
    const locales = localeRows.length ? localeRows.map((l) => l.locale) : [site.locale];
    const current = consentSettings(row?.consent);
    const spec = consentSpec(await getTranslations("settings.privacy"), locales, new Map(pages.map((p) => [`page:${p.slug}`, p.title])));
    const r = await reconcile(submitted, spec, consentValues(current, locales), { siteId, table: "site_settings", id: siteId });
    if ("conflict" in r) return { conflict: r.conflict };
    if ([...r.formData].some(([name, v]) => name.startsWith("text_") && typeof v === "string" && v.trim().length > CONSENT_TEXT_MAX)) return { error: t("privacy.tooLong", { max: CONSENT_TEXT_MAX }) };

    const values = { consent: consentFromForm(r.formData, locales, current), updatedAt: new Date() };
    const saved = row
      ? await db
          .update(siteSettings)
          .set(values)
          .where(and(eq(siteSettings.siteId, siteId), unchangedSince(siteSettings.updatedAt, row.updatedAt)))
          .returning({ id: siteSettings.id })
      : await db.insert(siteSettings).values({ siteId, ...values }).onConflictDoNothing().returning({ id: siteSettings.id });
    if (!saved.length) return { error: RACE };
    await emitEntity(siteId, "site_settings", siteId);
    // Every page carries the banner through its cached layout.
    await notifyRevalidate(site.slug, []);
    revalidatePath(`/${site.slug}`, "layout");
    return { ok: true, at: Date.now() };
  } catch (e) {
    console.error("[privacy] save failed", e);
    return { error: t("actions.generic") };
  }
}
