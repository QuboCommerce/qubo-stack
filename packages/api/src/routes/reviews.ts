import { Elysia, t } from "elysia";
import { eq } from "drizzle-orm";
import { db } from "@qubo/db/client";
import { getIntegration } from "@qubo/db/integrations";
import { siteLocale } from "@qubo/db/schema";
import { createPlaceReviews, fetchPlace } from "../lib/google-reviews";
import { tenancy } from "../plugins/tenancy";

const placeReviews = createPlaceReviews({
  source: async (siteId) => {
    const saved = await getIntegration(siteId, "google_places");
    return saved?.secret ? { placeId: saved.config.placeId, key: saved.secret } : null;
  },
  fetch: fetchPlace,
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
