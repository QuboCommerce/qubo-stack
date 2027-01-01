"use server";

import * as studio from "@qubo/studio";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import type { ActionState } from "@/lib/action-state";
import { getAccess, requireSiteFromForm } from "@/lib/admin";
import { emitEntity } from "@/lib/events";
import { screenLimitMessage } from "@/lib/screens";

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const orientationOf = (fd: FormData): studio.ScreenOrientation => (text(fd, "orientation") === "portrait" ? "portrait" : "landscape");
/** The page field posts a document id, "new" for a page made along with the screen, or "". */
const NEW_PAGE = "new";

async function fail(e: unknown): Promise<ActionState> {
  const t = await getTranslations("screens.errors");
  if (e instanceof studio.LimitError) return { error: await screenLimitMessage(await getAccess(), e.limit) };
  if (e instanceof studio.ValidationError) return { error: t("name") };
  if (e instanceof studio.NotFoundError) return { error: t("gone") };
  console.error("[screen-action]", e);
  return { error: t("generic") };
}

const done = (): ActionState => ({ ok: true, at: Date.now() });

async function newScreenPage(scope: studio.Scope, title: string) {
  const slug = title.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return studio.createPage(scope, {
    title,
    slug: ["tv", slug, crypto.randomUUID().slice(0, 4)].filter(Boolean).join("-"),
    data: { root: { props: { kind: "screen" } }, content: [] },
  });
}

export async function createScreenAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { site, user } = await requireSiteFromForm(formData);
  const scope: studio.Scope = { siteId: site.id, userId: user.id };
  try {
    const name = text(formData, "name");
    const page = text(formData, "page");
    const limit = (await getAccess()).screens[site.id]?.limit ?? null;
    // The screen comes first: the limit has to refuse before a page is made for it.
    const screen = await studio.createScreen(scope, { name, orientation: orientationOf(formData), documentId: page === NEW_PAGE ? null : page || null }, limit);
    if (page === NEW_PAGE) {
      const created = await newScreenPage(scope, screen.name);
      await studio.updateScreen(scope, screen.id, { documentId: created.documentId });
      await emitEntity(site.id, "page", created.id, "created");
    }
    await emitEntity(site.id, "screen", screen.id, "created");
  } catch (e) {
    return fail(e);
  } finally {
    revalidatePath(`/${site.slug}/screens`);
  }
  return done();
}

/** Settings of one screen, or one of its menu actions (`intent`). Screens outside the plan are refused. */
export async function updateScreenAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { site, user } = await requireSiteFromForm(formData);
  const scope: studio.Scope = { siteId: site.id, userId: user.id };
  const id = text(formData, "id");
  try {
    const access = await getAccess();
    if (access.lockedScreenIds.has(id)) return { error: await screenLimitMessage(access, access.screens[site.id]?.limit ?? 0) };
    const intent = text(formData, "intent");
    if (intent === "default") await studio.updateScreen(scope, id, { isDefault: true });
    else if (intent === "address") await studio.updateScreen(scope, id, { newToken: true });
    else {
      const name = text(formData, "name");
      const page = text(formData, "page");
      await studio.updateScreen(scope, id, { name, orientation: orientationOf(formData), ...(page === NEW_PAGE ? {} : { documentId: page || null }) });
      if (page === NEW_PAGE) {
        const created = await newScreenPage(scope, name);
        await studio.updateScreen(scope, id, { documentId: created.documentId });
        await emitEntity(site.id, "page", created.id, "created");
      }
    }
    await emitEntity(site.id, "screen", id);
  } catch (e) {
    return fail(e);
  } finally {
    revalidatePath(`/${site.slug}/screens`);
  }
  return done();
}

/** Deleting stays possible for screens outside the plan: it is how a site gets back within it. */
export async function deleteScreenAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { site, user } = await requireSiteFromForm(formData);
  const id = text(formData, "id");
  try {
    await studio.deleteScreen({ siteId: site.id, userId: user.id }, id);
    await emitEntity(site.id, "screen", id, "deleted");
  } catch (e) {
    return fail(e);
  } finally {
    revalidatePath(`/${site.slug}/screens`);
  }
  return done();
}
