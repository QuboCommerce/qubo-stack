"use server";

import { keyHint } from "@qubo/ai";
import { db } from "@qubo/db/client";
import { siteIntegration } from "@qubo/db/schema";
import { sealSecret } from "@qubo/db/seal";
import { INTEGRATIONS, integrationInput, isIntegrationKind, type IntegrationKind } from "@qubo/shared/integrations";
import { notifyRevalidate } from "@qubo/studio";
import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { canManage } from "@/components/settings/read-only-note";
import { requireSiteFromForm } from "@/lib/admin";
import type { ActionState } from "@/lib/action-state";

const rowOf = (siteId: string, kind: IntegrationKind) => and(eq(siteIntegration.siteId, siteId), eq(siteIntegration.kind, kind));

export async function saveIntegrationAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const { site, user } = await requireSiteFromForm(formData);
  const t = await getTranslations("settings.integrations");
  if (!canManage(site.memberRole)) return { error: t("errors.forbidden") };
  const kind = formData.get("kind");
  if (!isIntegrationKind(kind)) return { error: t("errors.unknown") };
  const def = INTEGRATIONS[kind];

  const parsed = def.config.safeParse(integrationInput(kind, formData));
  if (!parsed.success) return { error: t(`kinds.${kind}.fields.${String(parsed.error.issues[0]?.path[0])}.error` as Parameters<typeof t>[0]) };

  const secret = def.secret ? String(formData.get("secret") ?? "").trim().slice(0, 500) : "";
  try {
    if (def.secret && !secret) {
      const [saved] = await db.select({ id: siteIntegration.id }).from(siteIntegration).where(and(rowOf(site.id, kind), isNotNull(siteIntegration.secretEnc))).limit(1);
      if (!saved) return { error: t("errors.keyRequired", { provider: def.label }) };
    }
    const values = {
      config: parsed.data,
      enabled: formData.get("enabled") === "on",
      updatedById: user.id,
      updatedAt: new Date(),
      ...(secret && { secretEnc: sealSecret(secret), secretHint: keyHint(secret) }),
    };
    await db
      .insert(siteIntegration)
      .values({ siteId: site.id, kind, ...values })
      .onConflictDoUpdate({ target: [siteIntegration.siteId, siteIntegration.kind], set: values });
  } catch (e) {
    console.error("[integrations] save failed", kind, e);
    return { error: t("errors.generic") };
  }
  // Pages carry the public part (measurement ids) through their cached layout.
  await notifyRevalidate(site.slug, []);
  revalidatePath(`/${site.slug}/settings/integrations`);
  return { ok: true, at: Date.now() };
}

export async function removeIntegrationAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const { site } = await requireSiteFromForm(formData);
  const t = await getTranslations("settings.integrations");
  if (!canManage(site.memberRole)) return { error: t("errors.forbidden") };
  const kind = formData.get("kind");
  if (!isIntegrationKind(kind)) return { error: t("errors.unknown") };
  await db.delete(siteIntegration).where(rowOf(site.id, kind));
  // Pages carry the public part (measurement ids) through their cached layout.
  await notifyRevalidate(site.slug, []);
  revalidatePath(`/${site.slug}/settings/integrations`);
  return { ok: true, at: Date.now() };
}
