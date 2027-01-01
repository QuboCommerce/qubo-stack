import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { site } from "./site";
import { document } from "./studio";

export const screenOrientationEnum = pgEnum("screen_orientation", ["landscape", "portrait"]);

/** What a screen said about itself on its last check-in. */
export type ScreenSeenInfo = { width?: number; height?: number; userAgent?: string };

/**
 * An in-venue screen (a TV) that shows a document of the kind "screen" at
 * `/screen/<token>`. How many a site may have is a plan limit (`screensPerSite`).
 */
export const screen = pgTable(
  "screen",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Public address. Random, so it cannot be guessed; replacing it cuts the old address off. */
    token: text("token").notNull().unique(),
    documentId: uuid("document_id").references(() => document.id, { onDelete: "set null" }),
    orientation: screenOrientationEnum("orientation").notNull().default("landscape"),
    /** Also answers at `/screen`. At most one per site. */
    isDefault: boolean("is_default").notNull().default(false),
    lastSeenAt: timestamp("last_seen_at"),
    lastSeenInfo: jsonb("last_seen_info").$type<ScreenSeenInfo>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    updatedById: text("updated_by_id").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [index("screen_site_idx").on(t.siteId), uniqueIndex("screen_site_default_idx").on(t.siteId).where(sql`${t.isDefault}`)],
);
