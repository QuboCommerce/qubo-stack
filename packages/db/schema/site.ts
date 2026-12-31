import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  uuid,
  pgEnum,
  uniqueIndex,
  jsonb,
  decimal,
} from "drizzle-orm/pg-core";
import type { AppSettings } from "@qubo/shared/app";
import type { ConsentSettings } from "@qubo/shared/consent";
import { user } from "./auth";

export const organizationRoleEnum = pgEnum("organization_role", [
  "OWNER",
  "ADMIN",
  "STAFF",
  "VIEWER",
]);

/**
 * One organisation = one legal entity (its own VAT number, invoices, customers and GDPR
 * controller). Sites are brands/storefronts of that entity. Never put two companies in one org.
 */
export const organization = pgTable("organization", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Display name in the admin, e.g. "TLG Belgium". */
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  /** As registered, e.g. "TLG-BELGIUM" (KBO/BCE in Belgium). Used on invoices and legal pages. */
  legalName: text("legal_name"),
  legalForm: text("legal_form"),
  /** National company number, e.g. Belgian enterprise number 0655.678.923. */
  companyNumber: text("company_number"),
  vatNumber: text("vat_number"),
  addressLine1: text("address_line1"),
  addressLine2: text("address_line2"),
  postalCode: text("postal_code"),
  city: text("city"),
  /** ISO 3166-1 alpha-2. */
  country: text("country"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const organizationMember = pgTable(
  "organization_member",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: organizationRoleEnum("role").notNull().default("STAFF"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("organization_member_org_user_idx").on(
      table.organizationId,
      table.userId,
    ),
  ],
);

/**
 * A Site's type is the preset it was created from: it seeds capabilities,
 * system templates and the default flavor. Capabilities stay individually
 * toggleable afterwards, so the type never gates features on its own.
 */
export const siteTypeEnum = pgEnum("site_type", [
  "store",
  "services",
  "business",
  "editorial",
  "custom",
]);

/** Feature switches; keep in sync with `capabilities` in @qubo/blocks. */
export const siteCapabilityEnum = pgEnum("site_capability", [
  "commerce",
  "catalog",
  "booking",
  "leads",
  "blog",
  "accounts",
  "locales",
]);

export const site = pgTable("site", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  type: siteTypeEnum("type").notNull().default("store"),
  capabilities: siteCapabilityEnum("capabilities").array().notNull().default([]),
  description: text("description"),
  logo: text("logo"),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  currency: text("currency").notNull().default("EUR"),
  locale: text("locale").notNull().default("fr-BE"),
  /**
   * First publish; null = draft. Drafts are only reachable by staff and on the
   * PIN-locked preview host, and can move between organisations. Once set it
   * never clears: the site belongs to its organisation for good (orders,
   * invoices, customers). Taking a site offline is maintenance mode.
   */
  publishedAt: timestamp("published_at"),
  /**
   * In the recycle bin since. A trashed site resolves on no host, appears in no
   * list and counts against no quota, but keeps its slug and domains so a restore
   * is exact. Purged for good after TRASH_RETENTION_DAYS (studio `purgeTrashedSites`).
   */
  deletedAt: timestamp("deleted_at"),
  deletedById: text("deleted_by_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const siteDomain = pgTable("site_domain", {
  id: uuid("id").primaryKey().defaultRandom(),
  siteId: uuid("site_id")
    .notNull()
    .references(() => site.id, { onDelete: "cascade" }),
  /** Bare host (no `www.`); `www.`, `qubo.` and `preview.` variants follow it. */
  hostname: text("hostname").notNull().unique(),
  isPrimary: boolean("is_primary").notNull().default(false),
  /** Set once the TXT proof and the address record both check out. Never cleared by a failed recheck. */
  verifiedAt: timestamp("verified_at"),
  /** Value of the `_qubo-verify` TXT record that proves control of the domain. */
  verifyToken: text("verify_token").notNull().default(sql`replace(gen_random_uuid()::text, '-', '')`),
  /** Opens the login-free DNS instructions page; regenerate to revoke a shared link. */
  shareToken: text("share_token").notNull().unique().default(sql`replace(gen_random_uuid()::text, '-', '')`),
  /** Last DNS check, per record (see @qubo/domains `DnsReport`). */
  dns: jsonb("dns").$type<unknown>(),
  checkedAt: timestamp("checked_at"),
  nextCheckAt: timestamp("next_check_at").defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Two-letter schema.org day codes, Monday first. */
export const weekdays = ["mo", "tu", "we", "th", "fr", "sa", "su"] as const;
export type Weekday = (typeof weekdays)[number];

/** One opening-hours rule: the same times on each listed day ("09:00" to "18:00"). */
export type OpeningHoursRule = { days: Weekday[]; opens: string; closes: string };

/** Per-locale texts (`nl-BE` → text); the primary locale is the fallback. */
export type LocaleTexts = Record<string, string>;

export type AssistantSettings = {
  enabled: boolean;
  name: string;
  greeting: LocaleTexts;
  /** Who the assistant is and how it talks, in the site owner's words. */
  persona: string;
  /** When a conversation is flagged for a person. */
  handover: { onRequest: boolean; onNoAnswer: boolean; onContact: boolean };
  /** When the team can answer, in the site owner's words. */
  hours: string;
  /** Note under the message field: what happens with what visitors type. */
  disclaimers: LocaleTexts;
  /** AI replies per conversation before a person is asked to take over. */
  maxTurns: number;
  /** Pages whose text "Sync from site" imports. */
  pages: string[];
};

export const siteSettings = pgTable("site_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  siteId: uuid("site_id")
    .notNull()
    .unique()
    .references(() => site.id, { onDelete: "cascade" }),
  maintenanceMode: boolean("maintenance_mode").notNull().default(false),
  maintenanceMessage: text("maintenance_message"),
  maintenanceEnd: timestamp("maintenance_end"),
  /** Unlocks `preview.<domain>` (draft storefront). Regenerating it logs every previewer out. */
  previewPin: text("preview_pin"),
  timezone: text("timezone").notNull().default("Europe/Brussels"),
  /** Title tag of the home page and suffix of every other page ("Page | <meta title>"). Falls back to the site name. */
  metaTitle: text("meta_title"),
  metaDescription: text("meta_description"),
  /** Public contact details: footer defaults, LocalBusiness structured data and the legal pages. */
  phone: text("phone"),
  email: text("email"),
  /** schema.org type emitted for the business, e.g. "Store" or "Restaurant". Null = LocalBusiness. */
  businessType: text("business_type"),
  /** Free text such as "€€" or "€50 to €200". */
  priceRange: text("price_range"),
  /** Full URLs of the business's own profiles elsewhere (schema.org `sameAs`). */
  socialProfiles: jsonb("social_profiles").$type<string[]>().notNull().default([]),
  openingHours: jsonb("opening_hours").$type<OpeningHoursRule[]>().notNull().default([]),
  latitude: decimal("latitude", { precision: 9, scale: 6 }),
  longitude: decimal("longitude", { precision: 9, scale: 6 }),
  /** House rules the inbox AI follows when drafting replies: tone, hours, policies. */
  aiInstructions: text("ai_instructions"),
  /** The visitor-facing AI assistant of the live chat. Null = never set up. */
  assistant: jsonb("assistant").$type<AssistantSettings>(),
  /** Cookie banner and what it gates. Null = never set up, which is off. */
  consent: jsonb("consent").$type<ConsentSettings>(),
  /** The installable app (Settings > App). Null = never set up, which is off. */
  app: jsonb("app").$type<AppSettings>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
