import { boolean, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { site } from "./site";

/**
 * Third-party ids and keys, one row per site and kind (`@qubo/shared/integrations`).
 * The secret is sealed (`@qubo/db/seal`) and never leaves the server; the admin
 * only ever sees its hint. Read it through `getIntegration`.
 */
export const siteIntegration = pgTable(
  "site_integration",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    /** `@qubo/shared/integrations` INTEGRATIONS key. */
    kind: text("kind").notNull(),
    config: jsonb("config").$type<Record<string, unknown>>().notNull(),
    secretEnc: text("secret_enc"),
    secretHint: text("secret_hint"),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    updatedById: text("updated_by_id").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [unique("site_integration_site_kind_unique").on(t.siteId, t.kind)],
);
