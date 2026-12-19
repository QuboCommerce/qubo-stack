"use server";

import * as studio from "@qubo/studio";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireSite, type WriteScope } from "@/lib/admin";
import type { SaveOutcome } from "./studio-actions";
import { emitThemePublished } from "@/lib/events";

/**
 * Theme server actions for the Studio theme editor. Theme drafts autosave
 * like documents; publishing copies the draft to the live theme and records
 * a revision, so every published look can be restored.
 */

const canPublish = (role: string) => role === "OWNER" || role === "ADMIN";

async function context(slug: string, needsPublish = false, scope: WriteScope = "content") {
  const { user, site } = await requireSite(slug, "read");
  if (site.locked && scope === "content") throw new studio.StudioError("forbidden", (await getTranslations("studio.publishErrors"))("readOnly"));
  if (needsPublish && !canPublish(site.memberRole)) {
    const t = await getTranslations("onlineStore.errors");
    throw new studio.StudioError("forbidden", t("onlyAdmins"));
  }
  return { scope: { siteId: site.id, userId: user.id } satisfies studio.Scope, site };
}

async function message(e: unknown) {
  const t = await getTranslations("onlineStore.errors");
  if (e instanceof studio.ValidationError) {
    const issue = e.issues[0];
    return issue ? t("themeInvalid", { path: String(issue.path), message: issue.message }) : e.message;
  }
  if (e instanceof studio.StudioError) return e.message;
  console.error("[theme-action]", e);
  return t("themeGeneric");
}

export async function saveThemeDraftAction(
  slug: string,
  input: { themeId: string; data: unknown; baseVersion: number; force?: boolean },
): Promise<SaveOutcome> {
  try {
    const { scope } = await context(slug);
    // "Keep mine" after a conflict: save on top of whatever is current.
    const baseVersion = input.force ? (await studio.getTheme(scope, input.themeId)).draftVersion : input.baseVersion;
    const res = await studio.saveThemeDraft(scope, { id: input.themeId, data: input.data, baseVersion });
    const current = await studio.getTheme(scope, input.themeId);
    return {
      ok: true,
      version: res.version,
      savedAt: res.updatedAt.toISOString(),
      hasUnpublishedChanges: current.hasUnpublishedChanges,
      warnings: res.report.findings.filter((f) => f.severity !== "info").length,
    };
  } catch (e) {
    if (e instanceof studio.ConflictError) {
      return { ok: false, conflict: { version: e.current.version, updatedAt: e.current.updatedAt.toISOString(), updatedByName: null } };
    }
    return { ok: false, error: await message(e) };
  }
}

export async function loadThemeAction(slug: string, themeId: string) {
  try {
    const { scope } = await context(slug, false, "read");
    const t = await studio.getTheme(scope, themeId);
    return { ok: true as const, data: t.draft as unknown, version: t.draftVersion, hasUnpublishedChanges: t.hasUnpublishedChanges };
  } catch (e) {
    return { ok: false as const, error: await message(e) };
  }
}

export async function publishThemeAction(slug: string, input: { themeId: string; label?: string }) {
  try {
    const { scope, site } = await context(slug, true);
    const res = await studio.publishTheme(scope, { id: input.themeId, label: input.label });
    await emitThemePublished(site.id, input.themeId);
    const t = await studio.getTheme(scope, input.themeId);
    // Every page renders with the theme, so the whole site is stale.
    if (t.isActive) await studio.notifyRevalidate(site.slug, [studio.themeTag(site.id)]);
    revalidatePath(`/${site.slug}/online-store`);
    return { ok: true as const, version: res.version, publishedAt: res.publishedAt.toISOString() };
  } catch (e) {
    return { ok: false as const, error: await message(e) };
  }
}

/** Discards unpublished theme edits: the draft goes back to the live copy. */
export async function discardThemeDraftAction(slug: string, themeId: string) {
  try {
    const { scope } = await context(slug, false, "read");
    const t = await studio.getTheme(scope, themeId);
    if (!t.published) return { ok: false as const, error: (await getTranslations("onlineStore.errors"))("neverPublished") };
    await studio.saveThemeDraft(scope, { id: themeId, data: t.published, baseVersion: t.draftVersion });
    return loadThemeAction(slug, themeId);
  } catch (e) {
    return { ok: false as const, error: await message(e) };
  }
}

export type ThemeRevisionItem = { id: string; version: number; label: string | null; createdAt: string; createdByName: string | null };

export async function listThemeRevisionsAction(
  slug: string,
  themeId: string,
): Promise<{ ok: true; revisions: ThemeRevisionItem[] } | { ok: false; error: string }> {
  try {
    const { scope } = await context(slug, false, "read");
    const rows = await studio.listThemeRevisions(scope, themeId);
    return { ok: true, revisions: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
  } catch (e) {
    return { ok: false, error: await message(e) };
  }
}

export async function restoreThemeRevisionAction(slug: string, input: { themeId: string; revisionId: string }) {
  try {
    const { scope } = await context(slug);
    await studio.restoreThemeRevision(scope, { id: input.themeId, revisionId: input.revisionId });
    return loadThemeAction(slug, input.themeId);
  } catch (e) {
    return { ok: false as const, error: await message(e) };
  }
}
