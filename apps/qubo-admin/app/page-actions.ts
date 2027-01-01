"use server";

import type { Capability } from "@qubo/blocks";
import { blueprintLocale, pageBlueprint } from "@qubo/blocks/presets";
import * as studio from "@qubo/studio";
import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { requireSiteFromForm } from "@/lib/admin";
import { emitEntity } from "@/lib/events";
import { studioHref } from "@/lib/view-meta";

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

const fail = async (e: unknown): Promise<ActionState> => {
  if (e instanceof studio.StudioError) return { error: e.message };
  console.error("[page-action]", e);
  const t = await getTranslations("onlineStore.errors");
  return { error: t("generic") };
};

/**
 * Creates a page from a blueprint (starter sections, localized title and
 * URL) or blank, then opens it in the Studio. A blueprint whose modules are
 * off is refused here too, so the UI lock is not the only guard.
 */
export async function createPageAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let href: string;
  const t = await getTranslations("onlineStore.errors");
  const list = new Intl.ListFormat(await getLocale(), { type: "conjunction" });
  try {
    const { site, user } = await requireSiteFromForm(formData);
    const scope: studio.Scope = { siteId: site.id, userId: user.id };
    const capabilities = (site.capabilities ?? []) as Capability[];
    const blueprintId = text(formData, "blueprint");
    const blankKind = blueprintId === "app-screen" ? "app" : blueprintId === "tv-screen" ? "screen" : null;
    const blueprint = blueprintId && !blankKind ? pageBlueprint(blueprintId) : undefined;
    if (blueprintId && !blankKind && !blueprint) return { error: t("unknownBlueprint") };
    if (blueprint) {
      const missing = blueprint.requires.filter((c) => !capabilities.includes(c));
      if (missing.length) return { error: t("missingModules", { modules: list.format(missing.map(String)) }) };
    }
    const locale = blueprintLocale(site.locale);
    const title = text(formData, "title") || blueprint?.title[locale] || "";
    const slug = text(formData, "slug") || blueprint?.slug[locale];
    const created = await studio.createPage(scope, {
      title,
      slug,
      metaDescription: blueprint?.metaDescription[locale],
      data: blankKind ? { root: { props: { kind: blankKind } }, content: [] } : blueprint?.starter({ locale, siteName: site.name, capabilities }),
    });
    await emitEntity(site.id, "page", created.id, "created");
    revalidatePath(`/${site.slug}/online-store/pages`);
    href = studioHref(site.slug, `page:${created.id}`);
  } catch (e) {
    return await fail(e);
  }
  redirect(href);
}

/** Deletes a page and its document. Published pages vanish from the storefront at once. */
export async function deletePageAction(formData: FormData) {
  const { site, user } = await requireSiteFromForm(formData);
  const id = text(formData, "id");
  await studio.deletePage({ siteId: site.id, userId: user.id }, id);
  await emitEntity(site.id, "page", id, "deleted");
  await studio.notifyRevalidate(site.slug, []);
  revalidatePath(`/${site.slug}/online-store/pages`);
}
