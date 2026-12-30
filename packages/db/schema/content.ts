import {
  pgTable,
  text,
  timestamp,
  uuid,
  pgEnum,
  integer,
  jsonb,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { site } from "./site";
import { asset } from "./studio";
import { user } from "./auth";

export const postStatusEnum = pgEnum("post_status", [
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
]);

export const blogCategory = pgTable("blog_category", {
  id: uuid("id").primaryKey().defaultRandom(),
  siteId: uuid("site_id")
    .notNull()
    .references(() => site.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("blog_category_site_slug_idx").on(t.siteId, t.slug)]);

/** One gallery picture; an empty or missing `alt` falls back to the asset's own. */
export type PostGalleryItem = { assetId: string; alt?: string };

/** A blog post in one language. Rows are written by the post services in @qubo/studio. */
export const post = pgTable("post", {
  id: uuid("id").primaryKey().defaultRandom(),
  siteId: uuid("site_id")
    .notNull()
    .references(() => site.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  /** Language the post is written in, e.g. "nl-BE". */
  locale: text("locale").notNull(),
  /** Legacy body, never rendered; `bodyHtml` is the one in use. */
  content: text("content"),
  /** Sanitised Tiptap HTML, the same markup the `Text` block stores. */
  bodyHtml: text("body_html"),
  excerpt: text("excerpt"),
  /** Legacy cover URL; `coverAssetId` wins. */
  coverImage: text("cover_image"),
  coverAssetId: uuid("cover_asset_id").references(() => asset.id, { onDelete: "set null" }),
  gallery: jsonb("gallery").$type<PostGalleryItem[]>().notNull().default([]),
  tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
  /** Computed from the body on save; null while it is empty. */
  readingMinutes: integer("reading_minutes"),
  metaTitle: text("meta_title"),
  metaDescription: text("meta_description"),
  status: postStatusEnum("status").notNull().default("DRAFT"),
  publishedAt: timestamp("published_at"),
  authorId: text("author_id").references(() => user.id, {
    onDelete: "set null",
  }),
  updatedById: text("updated_by_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("post_site_locale_slug_idx").on(t.siteId, t.locale, t.slug)]);

export const postCategory = pgTable("post_category", {
  postId: uuid("post_id")
    .notNull()
    .references(() => post.id, { onDelete: "cascade" }),
  blogCategoryId: uuid("blog_category_id")
    .notNull()
    .references(() => blogCategory.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.postId, t.blogCategoryId] })]);
