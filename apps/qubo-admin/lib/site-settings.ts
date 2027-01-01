import { db } from "@qubo/db/client";
import { siteSettings } from "@qubo/db/schema";
import { and, eq } from "drizzle-orm";
import { emitEntity } from "@/lib/events";
import { unchangedSince } from "@/lib/merge-server";
import { getLocales } from "@/lib/queries";

/** Languages a settings form has a field for: those of the site, or its main one. */
export async function siteLocaleCodes(site: { id: string; locale: string }): Promise<string[]> {
  const rows = await getLocales(site.id);
  return rows.length ? rows.map((l) => l.locale) : [site.locale];
}

/** Writes columns of the settings row. `false`: someone else saved since `row` was read. */
export async function saveSiteSettings(siteId: string, row: { updatedAt: Date } | undefined, values: Partial<typeof siteSettings.$inferInsert>): Promise<boolean> {
  const next = { ...values, updatedAt: new Date() };
  const saved = row
    ? await db
        .update(siteSettings)
        .set(next)
        .where(and(eq(siteSettings.siteId, siteId), unchangedSince(siteSettings.updatedAt, row.updatedAt)))
        .returning({ id: siteSettings.id })
    : await db.insert(siteSettings).values({ siteId, ...next }).onConflictDoNothing().returning({ id: siteSettings.id });
  if (!saved.length) return false;
  await emitEntity(siteId, "site_settings", siteId);
  return true;
}
