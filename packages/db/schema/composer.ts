import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { site } from "./site";
import { document, documentRevision } from "./studio";

/** A conversation with Qubit in the Studio's Composer. It belongs to one document. */
export const composerThread = pgTable(
  "composer_thread",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    /** Taken from the first request, then editable. */
    title: text("title").notNull(),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("composer_thread_document_idx").on(t.documentId, t.updatedAt), index("composer_thread_site_idx").on(t.siteId, t.updatedAt)],
);

export const composerRoleEnum = pgEnum("composer_role", ["user", "qubit"]);

/** `held` is a request written by someone who was not editing the document; it runs when they ask again. */
export const composerStatusEnum = pgEnum("composer_status", ["held", "queued", "running", "done", "proposed", "stopped", "failed"]);

/** `suggest` proposes changes, `apply` puts them in the draft. */
export const composerLevelEnum = pgEnum("composer_level", ["suggest", "apply"]);

/** One turn is two rows: the request (`user`) and the answer (`qubit`), which carries the run. */
export const composerMessage = pgTable(
  "composer_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => composerThread.id, { onDelete: "cascade" }),
    role: composerRoleEnum("role").notNull(),
    text: text("text").notNull().default(""),
    status: composerStatusEnum("status").notNull().default("done"),
    level: composerLevelEnum("level").notNull().default("apply"),
    /** The block the request was about, when one was selected. */
    nodeId: text("node_id"),
    /** `ComposerCall[]` of `@qubo/studio`. */
    toolCalls: jsonb("tool_calls").notNull().default([]),
    /** Checkpoint holding the result of this turn. */
    revisionId: uuid("revision_id").references(() => documentRevision.id, { onDelete: "set null" }),
    /** Revision holding the document as it was before this turn: what "Undo this turn" restores. */
    baseRevisionId: uuid("base_revision_id").references(() => documentRevision.id, { onDelete: "set null" }),
    undoneAt: timestamp("undone_at"),
    /** Why the run ended early: an AI error code, or `steps`, `tokens`, `lease`, `conflict`, `interrupted`. */
    reason: text("reason"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("composer_message_thread_idx").on(t.threadId, t.createdAt)],
);

/** What people asked Qubit for that it has no tool for. */
export const composerRequest = pgTable(
  "composer_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    wanted: text("wanted").notNull(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("composer_request_site_idx").on(t.siteId, t.createdAt)],
);
