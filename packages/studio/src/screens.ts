import { createHash, randomBytes } from "node:crypto";
import { document, page, screen, site, theme, type ScreenSeenInfo } from "@qubo/db/schema";
import { and, asc, count, eq, isNull, lt, or } from "drizzle-orm";
import { db, type Scope, type Tx } from "./db";
import { LimitError, NotFoundError, ValidationError } from "./errors";
import { getLiveTheme } from "./themes";
import { renderableDocument } from "./translations";

/**
 * In-venue screens: a TV opens `/screen/<token>` and plays one document.
 * How many a site may have is decided by the plan; callers pass that limit in,
 * and it is checked while the site row is locked, so two people adding a
 * screen at once cannot end up over it.
 */

export type ScreenOrientation = (typeof screen.$inferSelect)["orientation"];
/** `/screen` without a token asks for this one: the site's default screen. */
export const DEFAULT_SCREEN = "default";
/** A screen checks in every 30 s; missing two in a row and a bit counts as offline. */
export const SCREEN_ONLINE_MS = 90_000;
const TOUCH_EVERY_MS = 10_000;

const newToken = () => randomBytes(12).toString("base64url");
export const screenOnline = (lastSeenAt: Date | null, now = Date.now()) => lastSeenAt !== null && now - lastSeenAt.getTime() < SCREEN_ONLINE_MS;

function cleanName(name: string) {
  const v = name.trim().slice(0, 80);
  if (!v) throw new ValidationError([{ path: "name", message: "Give the screen a name." }]);
  return v;
}

/** Only this site's own pages can be put on a screen. */
async function assertDocument(tx: Tx, scope: Scope, documentId: string) {
  const [hit] = await tx.select({ id: page.id }).from(page).where(and(eq(page.documentId, documentId), eq(page.siteId, scope.siteId))).limit(1);
  if (!hit) throw new NotFoundError("Page");
}

async function own(tx: Tx | typeof db, scope: Scope, id: string) {
  const [row] = await tx.select().from(screen).where(and(eq(screen.id, id), eq(screen.siteId, scope.siteId))).limit(1);
  if (!row) throw new NotFoundError("Screen");
  return row;
}

export async function listScreens(scope: Scope) {
  return db
    .select({ screen, pageId: page.id, pageTitle: page.title, publishedAt: document.publishedAt })
    .from(screen)
    .leftJoin(document, eq(document.id, screen.documentId))
    .leftJoin(page, eq(page.documentId, screen.documentId))
    .where(eq(screen.siteId, scope.siteId))
    .orderBy(asc(screen.createdAt), asc(screen.id))
    .then((rows) => rows.map(({ screen: s, ...r }) => ({ ...s, ...r })));
}

/** `limit`: how many screens the plan gives this site; null for no limit. The first screen becomes the default. */
export async function createScreen(scope: Scope, input: { name: string; orientation?: ScreenOrientation; documentId?: string | null }, limit: number | null) {
  const name = cleanName(input.name);
  return db.transaction(async (tx) => {
    await tx.select({ id: site.id }).from(site).where(eq(site.id, scope.siteId)).for("update");
    const [{ n } = { n: 0 }] = await tx.select({ n: count() }).from(screen).where(eq(screen.siteId, scope.siteId));
    if (limit !== null && n >= limit) throw new LimitError(limit, `This plan covers ${limit} screens per site.`);
    if (input.documentId) await assertDocument(tx, scope, input.documentId);
    const [row] = await tx
      .insert(screen)
      .values({ siteId: scope.siteId, name, token: newToken(), orientation: input.orientation, documentId: input.documentId || null, isDefault: n === 0, updatedById: scope.userId ?? null })
      .returning();
    return row!;
  });
}

export async function updateScreen(
  scope: Scope,
  id: string,
  input: { name?: string; orientation?: ScreenOrientation; documentId?: string | null; isDefault?: true; /** Cuts the old address off. */ newToken?: true },
) {
  return db.transaction(async (tx) => {
    // The one-default rule spans the site's rows, so changes to it take turns.
    if (input.isDefault) await tx.select({ id: site.id }).from(site).where(eq(site.id, scope.siteId)).for("update");
    await own(tx, scope, id);
    if (input.documentId) await assertDocument(tx, scope, input.documentId);
    if (input.isDefault) await tx.update(screen).set({ isDefault: false }).where(and(eq(screen.siteId, scope.siteId), eq(screen.isDefault, true)));
    const [row] = await tx
      .update(screen)
      .set({
        ...(input.name !== undefined ? { name: cleanName(input.name) } : {}),
        ...(input.orientation ? { orientation: input.orientation } : {}),
        ...(input.documentId !== undefined ? { documentId: input.documentId || null } : {}),
        ...(input.isDefault ? { isDefault: true } : {}),
        ...(input.newToken ? { token: newToken(), lastSeenAt: null, lastSeenInfo: null } : {}),
        updatedAt: new Date(),
        updatedById: scope.userId ?? null,
      })
      .where(eq(screen.id, id))
      .returning();
    return row!;
  });
}

export async function deleteScreen(scope: Scope, id: string) {
  await own(db, scope, id);
  await db.delete(screen).where(eq(screen.id, id));
}

// ------------------------------------------------------------- playback ---

/** What a screen has to know between reloads. `version` is null while there is nothing published to play. */
export type ScreenState = { id: string; name: string; orientation: ScreenOrientation; version: string | null };

const byToken = (siteId: string, token: string) => and(eq(screen.siteId, siteId), token === DEFAULT_SCREEN ? eq(screen.isDefault, true) : eq(screen.token, token));

/**
 * The state of a screen by its public token, or null when there is none.
 * `version` changes whenever what it plays does: another page, a publish of
 * that page or of the theme, or a turned screen.
 */
export async function screenState(siteId: string, token: string): Promise<(ScreenState & { documentId: string | null }) | null> {
  const [row] = await db
    .select({ id: screen.id, name: screen.name, orientation: screen.orientation, documentId: screen.documentId, revision: document.publishedRevisionId, publishedAt: document.publishedAt, themeId: theme.id, themeAt: theme.publishedAt })
    .from(screen)
    .leftJoin(document, eq(document.id, screen.documentId))
    .leftJoin(theme, and(eq(theme.siteId, screen.siteId), eq(theme.isActive, true)))
    .where(byToken(siteId, token))
    .limit(1);
  if (!row) return null;
  const { revision, publishedAt, themeId, themeAt, ...state } = row;
  const parts = [state.documentId, revision, publishedAt?.getTime(), themeId, themeAt?.getTime(), state.orientation];
  return { ...state, version: publishedAt ? createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 16) : null };
}

/** The published document and theme a screen plays; null when it has nothing to show. */
export async function screenView(siteId: string, token: string, locale?: string) {
  const state = await screenState(siteId, token);
  if (!state?.version || !state.documentId) return null;
  const [data, live] = await Promise.all([renderableDocument(siteId, state.documentId, locale), getLiveTheme(siteId)]);
  return data ? { ...state, data, theme: live } : null;
}

/** Notes that a screen checked in. At most one write per 10 s, however often it is asked. */
export async function touchScreen(id: string, info: ScreenSeenInfo) {
  const now = new Date();
  await db
    .update(screen)
    .set({ lastSeenAt: now, lastSeenInfo: info })
    .where(and(eq(screen.id, id), or(isNull(screen.lastSeenAt), lt(screen.lastSeenAt, new Date(now.getTime() - TOUCH_EVERY_MS)))));
}
