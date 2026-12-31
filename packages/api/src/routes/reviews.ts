import { Elysia, t } from "elysia";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@qubo/db/client";
import { getIntegration } from "@qubo/db/integrations";
import { siteIntegration, siteLocale } from "@qubo/db/schema";
import { createPlaceReviews, fetchPlace, type PlaceReviews } from "../lib/google-reviews";
import { tenancy } from "../plugins/tenancy";

const row = (siteId: string) => and(eq(siteIntegration.siteId, siteId), eq(siteIntegration.kind, "google_places"));

/** The last good answer per language sits beside the settings, in `config.lastGood`; saving the settings clears it. */
const placeReviews = createPlaceReviews({
  source: async (siteId) => {
    const saved = await getIntegration(siteId, "google_places");
    return saved?.secret ? { placeId: saved.config.placeId, key: saved.secret } : null;
  },
  fetch: fetchPlace,
  lastGood: async (siteId, language) => {
    const [found] = await db
      .select({ value: sql<PlaceReviews | null>`${siteIntegration.config} -> 'lastGood' -> ${language}::text` })
      .from(siteIntegration)
      .where(row(siteId))
      .limit(1);
    return found?.value ?? null;
  },
  // `updated_at` stays: it is the version the settings form saves against.
  save: (siteId, placeId, language, value) =>
    db
      .update(siteIntegration)
      .set({
        config: sql`${siteIntegration.config} || jsonb_build_object('lastGood', coalesce(${siteIntegration.config} -> 'lastGood', '{}'::jsonb) || jsonb_build_object(${language}::text, ${JSON.stringify(value)}::jsonb))`,
      })
      .where(and(row(siteId), sql`${siteIntegration.config} ->> 'placeId' = ${placeId}`)),
});

/** Anonymous review reads. `google` is null when the site has no Google source or Google never answered. */
export const reviews = new Elysia({ prefix: "/reviews" }).use(tenancy).get(
  "/google",
  async ({ site, query, status }) => {
    if (!site) return status(400, { error: "site_not_resolved" });
    const locales = await db.select({ locale: siteLocale.locale, isPrimary: siteLocale.isPrimary }).from(siteLocale).where(eq(siteLocale.siteId, site.id));
    // Only languages of the site: every new one costs a call to Google.
    const locale = locales.find((l) => l.locale === query.locale)?.locale ?? locales.find((l) => l.isPrimary)?.locale ?? site.locale;
    return { google: await placeReviews(site.id, locale.split("-")[0]!) };
  },
  { query: t.Object({ locale: t.Optional(t.String()) }) },
);
