import { apply, registry, type Command } from "@qubo/blocks";
import { asset, assetUsage, document, documentRevision, page, site, translation, user } from "@qubo/db/schema";
import { and, desc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { assertDraftPolicy, assetIdsOf, prepare, sameDocument, stringsOf, translationPath, upgraded, type DocumentData, type ValidationIssue } from "./content";
import { db, type Executor, type Scope, type Tx } from "./db";
import { ConflictError, NotFoundError, ValidationError } from "./errors";

export type DocumentKind = (typeof document.$inferSelect)["kind"];
export type RevisionKind = (typeof documentRevision.$inferSelect)["kind"];

export type StudioDocument = {
  id: string;
  siteId: string;
  kind: DocumentKind;
  draft: DocumentData;
  draftVersion: number;
  published: DocumentData | null;
  publishedAt: Date | null;
  publishedRevisionId: string | null;
  /** True when the draft differs from what storefronts render. */
  hasUnpublishedChanges: boolean;
  updatedAt: Date;
  updatedById: string | null;
};

export type SaveResult = { version: number; updatedAt: Date; issues: ValidationIssue[]; hasUnpublishedChanges: boolean };

export type RevisionSummary = {
  id: string;
  version: number;
  kind: RevisionKind;
  label: string | null;
  createdAt: Date;
  createdById: string | null;
  createdByName: string | null;
  isPublished: boolean;
};


function view(row: typeof document.$inferSelect): StudioDocument {
  return {
    id: row.id,
    siteId: row.siteId,
    kind: row.kind,
    draft: upgraded(row.draftData as DocumentData),
    draftVersion: row.draftVersion,
    published: row.publishedData ? upgraded(row.publishedData as DocumentData) : null,
    publishedAt: row.publishedAt,
    publishedRevisionId: row.publishedRevisionId,
    hasUnpublishedChanges: row.publishedData == null || !sameDocument(row.draftData, row.publishedData),
    updatedAt: row.updatedAt,
    updatedById: row.updatedById,
  };
}

async function load(ex: Executor, scope: Scope, id: string, lock = false) {
  const q = ex
    .select()
    .from(document)
    .where(and(eq(document.id, id), eq(document.siteId, scope.siteId)))
    .limit(1);
  // A document from another site is indistinguishable from a missing one.
  const [row] = lock ? await q.for("update") : await q;
  if (!row) throw new NotFoundError();
  return row;
}

export async function getDocument(scope: Scope, id: string): Promise<StudioDocument> {
  return view(await load(db, scope, id));
}

/** Creates an empty (or seeded) draft document. Used by page/template creation. */
export async function createDocument(
  scope: Scope,
  input: { kind: DocumentKind; data?: DocumentData },
  ex: Executor = db,
): Promise<StudioDocument> {
  const { data } = prepare(input.data ?? { root: { props: {} }, content: [] });
  const [row] = await ex
    .insert(document)
    .values({ siteId: scope.siteId, kind: input.kind, draftData: data, updatedById: scope.userId ?? null })
    .returning();
  return view(row!);
}

type DocumentRow = typeof document.$inferSelect;

function assertVersion(row: DocumentRow, baseVersion: number) {
  if (row.draftVersion === baseVersion) return;
  throw new ConflictError({ version: row.draftVersion, updatedAt: row.updatedAt, updatedById: row.updatedById });
}

/** Writes prepared content over a locked row and refreshes everything derived from it. */
async function writeDraft(tx: Tx, scope: Scope, row: DocumentRow, content: ReturnType<typeof prepare>): Promise<SaveResult> {
  const { data, issues } = content;
  const [saved] = await tx
    .update(document)
    .set({
      draftData: data,
      draftVersion: sql`${document.draftVersion} + 1`,
      updatedAt: new Date(),
      updatedById: scope.userId ?? null,
    })
    .where(eq(document.id, row.id))
    .returning({ version: document.draftVersion, updatedAt: document.updatedAt });
  await syncAssetUsage(tx, scope, row.id, data);
  await markStaleTranslations(tx, scope, row.id, data);
  return {
    version: saved!.version,
    updatedAt: saved!.updatedAt,
    issues,
    hasUnpublishedChanges: row.publishedData == null || !sameDocument(data, row.publishedData),
  };
}

async function siteCapabilities(tx: Tx, scope: Scope) {
  const [s] = await tx.select({ capabilities: site.capabilities }).from(site).where(eq(site.id, scope.siteId));
  return s!.capabilities;
}

/**
 * Saves the editor state. `baseVersion` is the draftVersion the editor loaded
 * or last saved; if someone else saved in between, a ConflictError carries the
 * winning version so the UI can offer "reload" or "overwrite". Content is held
 * to the same policy as commands (see `assertDraftPolicy`).
 */
export async function saveDraft(
  scope: Scope,
  input: { id: string; data: unknown; baseVersion: number },
): Promise<SaveResult> {
  const content = prepare(input.data);
  return db.transaction(async (tx) => {
    const row = await load(tx, scope, input.id, true);
    assertVersion(row, input.baseVersion);
    assertDraftPolicy(content.data, {
      audience: scope.audience,
      capabilities: await siteCapabilities(tx, scope),
      previous: [row.draftData as DocumentData, row.publishedData as DocumentData | null],
    });
    return writeDraft(tx, scope, row, content);
  });
}

/** Overwrites regardless of version — the "keep mine" branch of a conflict. */
export async function forceSaveDraft(scope: Scope, input: { id: string; data: unknown }) {
  const { draftVersion } = await load(db, scope, input.id);
  return saveDraft(scope, { ...input, baseVersion: draftVersion });
}

/** Puts a version from the document's own history back in the draft. It was accepted once, so no policy check. */
async function writeStoredDraft(scope: Scope, id: string, data: unknown): Promise<SaveResult> {
  const content = prepare(data);
  return db.transaction(async (tx) => writeDraft(tx, scope, await load(tx, scope, id, true), content));
}

/**
 * Applies commands to the draft and records the result as a checkpoint named
 * `label`, all in one transaction. A refused command throws a ValidationError
 * listing the reasons and nothing is written.
 */
export async function applyCommands(
  scope: Scope,
  input: { id: string; commands: readonly Command[]; baseVersion: number; label?: string; deny?: readonly string[] },
): Promise<SaveResult & { created: string[]; revisionId: string }> {
  return db.transaction(async (tx) => {
    const row = await load(tx, scope, input.id, true);
    assertVersion(row, input.baseVersion);
    const result = apply(prepare(row.draftData).data, registry, input.commands, {
      audience: scope.audience,
      capabilities: await siteCapabilities(tx, scope),
      deny: input.deny,
    });
    if (result.issues.length) throw new ValidationError(result.issues);
    const content = prepare(result.data);
    const saved = await writeDraft(tx, scope, row, content);
    const revision = await writeCheckpoint(tx, scope, row.id, content.data, input.label);
    return { ...saved, created: result.created, revisionId: revision.revisionId };
  });
}

async function nextRevisionVersion(tx: Tx, documentId: string) {
  const [r] = await tx
    .select({ v: max(documentRevision.version) })
    .from(documentRevision)
    .where(eq(documentRevision.documentId, documentId));
  return (r?.v ?? 0) + 1;
}

/**
 * Publishes the current draft: strict validation, then an immutable revision.
 * Storefronts only ever read `publishedData`.
 */
export async function publish(
  scope: Scope,
  input: { id: string; label?: string; baseVersion?: number },
): Promise<{ revisionId: string; version: number; publishedAt: Date }> {
  return db.transaction(async (tx) => {
    const row = await load(tx, scope, input.id, true);
    if (input.baseVersion != null) assertVersion(row, input.baseVersion);
    const { data } = prepare(row.draftData, { strict: true });
    const version = await nextRevisionVersion(tx, row.id);
    const publishedAt = new Date();
    const [rev] = await tx
      .insert(documentRevision)
      .values({
        documentId: row.id,
        version,
        kind: "publish",
        data,
        label: input.label?.trim() || null,
        createdById: scope.userId ?? null,
      })
      .returning({ id: documentRevision.id });
    await tx
      .update(document)
      .set({ draftData: data, publishedData: data, publishedRevisionId: rev!.id, publishedAt })
      .where(eq(document.id, row.id));
    if (row.kind === "page") {
      await tx.update(page).set({ state: "PUBLISHED", publishedAt, updatedAt: publishedAt }).where(eq(page.documentId, row.id));
    }
    return { revisionId: rev!.id, version, publishedAt };
  });
}

async function writeCheckpoint(tx: Tx, scope: Scope, documentId: string, data: unknown, label?: string) {
  const version = await nextRevisionVersion(tx, documentId);
  const [rev] = await tx
    .insert(documentRevision)
    .values({
      documentId,
      version,
      kind: "checkpoint",
      data,
      label: label?.trim() || null,
      createdById: scope.userId ?? null,
    })
    .returning({ id: documentRevision.id, createdAt: documentRevision.createdAt });
  return { revisionId: rev!.id, version, createdAt: rev!.createdAt };
}

/** Named snapshot of the draft without publishing ("Save version"). */
export async function createCheckpoint(scope: Scope, input: { id: string; label?: string }) {
  return db.transaction(async (tx) => {
    const row = await load(tx, scope, input.id, true);
    return writeCheckpoint(tx, scope, row.id, row.draftData, input.label);
  });
}

export async function listRevisions(scope: Scope, id: string, opts: { limit?: number } = {}): Promise<RevisionSummary[]> {
  const doc = await load(db, scope, id);
  const rows = await db
    .select({
      id: documentRevision.id,
      version: documentRevision.version,
      kind: documentRevision.kind,
      label: documentRevision.label,
      createdAt: documentRevision.createdAt,
      createdById: documentRevision.createdById,
      createdByName: user.name,
    })
    .from(documentRevision)
    .leftJoin(user, eq(user.id, documentRevision.createdById))
    .where(eq(documentRevision.documentId, doc.id))
    .orderBy(desc(documentRevision.version))
    .limit(opts.limit ?? 100);
  return rows.map((r) => ({ ...r, isPublished: r.id === doc.publishedRevisionId }));
}

export async function getRevision(scope: Scope, id: string, revisionId: string) {
  await load(db, scope, id);
  const [rev] = await db
    .select()
    .from(documentRevision)
    .where(and(eq(documentRevision.id, revisionId), eq(documentRevision.documentId, id)))
    .limit(1);
  if (!rev) throw new NotFoundError("Revision");
  return { ...rev, data: rev.data as DocumentData };
}

/**
 * Loads a revision into the draft. Nothing goes live until the merchant
 * publishes, so restoring is always safe; use `rollback` to go live at once.
 */
export async function restoreRevision(scope: Scope, input: { id: string; revisionId: string }): Promise<SaveResult> {
  const rev = await getRevision(scope, input.id, input.revisionId);
  return writeStoredDraft(scope, input.id, rev.data);
}

/** Restore + publish in one step: the storefront returns to that revision. */
export async function rollback(scope: Scope, input: { id: string; revisionId: string }) {
  const rev = await getRevision(scope, input.id, input.revisionId);
  await restoreRevision(scope, input);
  return publish(scope, { id: input.id, label: `Rollback to v${rev.version}` });
}

/** Throws away unpublished edits. */
export async function discardDraft(scope: Scope, id: string): Promise<SaveResult> {
  const row = await load(db, scope, id);
  if (row.publishedData == null) throw new NotFoundError("Published version");
  return writeStoredDraft(scope, id, row.publishedData);
}

// ------------------------------------------------------------ side effects ---

/** Rebuilds the "where is this image used" index for one document. */
async function syncAssetUsage(tx: Tx, scope: Scope, documentId: string, data: DocumentData) {
  await tx.delete(assetUsage).where(eq(assetUsage.documentId, documentId));
  const ids = assetIdsOf(data);
  if (!ids.length) return;
  // Only index assets that exist in this site's organization.
  const [s] = await tx.select({ org: site.organizationId }).from(site).where(eq(site.id, scope.siteId));
  const known = await tx
    .select({ id: asset.id })
    .from(asset)
    .where(and(inArray(asset.id, ids), eq(asset.organizationId, s!.org)));
  if (known.length) await tx.insert(assetUsage).values(known.map((a) => ({ assetId: a.id, documentId })));
}

/** Flags translations whose source text changed since they were written. */
async function markStaleTranslations(tx: Tx, scope: Scope, documentId: string, data: DocumentData) {
  const ownerRef = `document:${documentId}`;
  const rows = await tx
    .select({ id: translation.id, path: translation.path, sourceHash: translation.sourceHash })
    .from(translation)
    .where(and(eq(translation.siteId, scope.siteId), eq(translation.ownerRef, ownerRef), ne(translation.status, "stale")));
  if (!rows.length) return;
  const current = new Map(stringsOf(data).map((s) => [translationPath(s.nodeId, s.path), s.sourceHash]));
  // Leaves that vanished keep their row (the node may come back via undo/restore).
  const stale = rows.filter((r) => current.has(r.path) && current.get(r.path) !== r.sourceHash).map((r) => r.id);
  if (stale.length) {
    await tx.update(translation).set({ status: "stale", updatedAt: new Date() }).where(inArray(translation.id, stale));
  }
}
