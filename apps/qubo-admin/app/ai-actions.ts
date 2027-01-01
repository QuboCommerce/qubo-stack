"use server";

import { db } from "@qubo/db/client";
import { aiSettings, siteSettings } from "@qubo/db/schema";
import { aiEntitled, assertAllowedUrl, endpointFor, getAiSettings, keyHint, providerById, run, sealSecret } from "@qubo/ai/server";
import { draftReply, triageConversation } from "@qubo/inbox/ai";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireSiteFromForm } from "@/lib/admin";
import type { ActionState } from "@/lib/action-state";
import { aiErrorMessage } from "@/lib/ai-error";

async function requireOrgManager(formData: FormData) {
  const ctx = await requireSiteFromForm(formData);
  if (ctx.site.memberRole !== "OWNER" && ctx.site.memberRole !== "ADMIN") throw new Error((await getTranslations("studio.ai"))("forbidden"));
  return ctx;
}

const settingsSchema = (t: Awaited<ReturnType<typeof getTranslations<"studio.ai">>>) => z.object({
  provider: z.string().refine((p) => providerById(p), t("pickProvider")),
  model: z.string().trim().min(1, t("enterModel")).max(120),
  baseUrl: z.string().trim().max(300).optional().default(""),
  // Goes into a request header, so anything else is a bad paste.
  apiKey: z.string().trim().max(500, t("keyShape")).regex(/^[\x21-\x7e]*$/, t("keyShape")).optional().default(""),
  clearKey: z.enum(["on"]).optional(),
  triage: z.enum(["on"]).optional(),
  drafts: z.enum(["on"]).optional(),
  monthlyTokens: z
    .string()
    .trim()
    .regex(/^\d*$/, t("budgetWhole"))
    .optional()
    .default(""),
});

/** The form as it would be stored, with the saved key when it still belongs to the chosen provider and address. */
async function readSettings(organizationId: string, formData: FormData) {
  const t = await getTranslations("studio.ai");
  if (!(await aiEntitled(organizationId))) return { error: t("planRequired") };
  const parsed = settingsSchema(t).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t("checkFields") };
  const d = parsed.data;
  const provider = providerById(d.provider)!;
  const baseUrl = provider.baseUrl ? null : d.baseUrl.replace(/\/+$/, "");
  if (!provider.baseUrl) {
    if (!baseUrl) return { error: t("enterServer") };
    await assertAllowedUrl(baseUrl);
  }
  const existing = await getAiSettings(organizationId);
  const saved = existing?.provider === d.provider && !d.clearKey ? existing : null;
  // A key is only ever sent to the address it was entered for.
  if (!d.apiKey && saved?.apiKeyEnc && saved.baseUrl !== baseUrl) return { error: t("keyForAddress") };
  const key = d.apiKey ? { apiKeyEnc: sealSecret(d.apiKey), apiKeyHint: keyHint(d.apiKey) } : { apiKeyEnc: saved?.apiKeyEnc ?? null, apiKeyHint: saved?.apiKeyHint ?? null };
  if (provider.keyRequired && !key.apiKeyEnc) return { error: t("pasteKey", { provider: provider.label }) };
  return {
    values: {
      provider: d.provider,
      model: d.model,
      baseUrl,
      triage: d.triage === "on",
      drafts: d.drafts === "on",
      monthlyTokens: d.monthlyTokens ? Math.min(Number(d.monthlyTokens), 2_000_000_000) : null,
      ...key,
    },
  };
}

export async function saveAiSettingsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { site, user } = await requireOrgManager(formData);
    const read = await readSettings(site.organizationId, formData);
    if (!read.values) return { error: read.error };
    const values = { ...read.values, updatedById: user.id, updatedAt: new Date() };
    await db
      .insert(aiSettings)
      .values({ organizationId: site.organizationId, ...values })
      .onConflictDoUpdate({ target: aiSettings.organizationId, set: values });
    revalidatePath(`/${site.slug}/settings/ai`);
    return { ok: true, at: Date.now() };
  } catch (e) {
    return { error: await aiErrorMessage(e) };
  }
}

export async function removeAiSettingsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { site } = await requireOrgManager(formData);
    await db.delete(aiSettings).where(eq(aiSettings.organizationId, site.organizationId));
    revalidatePath(`/${site.slug}/settings/ai`);
    return { ok: true, at: Date.now() };
  } catch (e) {
    return { error: await aiErrorMessage(e) };
  }
}

/** Round trip with the form as it stands, saved or not; counts as usage but ignores the budget. */
export async function testAiAction(_: ActionState, formData: FormData): Promise<ActionState & { reply?: string }> {
  const t = await getTranslations("studio.ai");
  try {
    const { site } = await requireOrgManager(formData);
    const read = await readSettings(site.organizationId, formData);
    if (!read.values) return { error: read.error };
    const ready = { settings: read.values, endpoint: endpointFor(read.values) };
    const out = await run(ready, { orgId: site.organizationId, siteId: site.id, feature: "test" }, [{ role: "user", content: "Reply with the single word: ready" }], { maxTokens: 200 });
    revalidatePath(`/${site.slug}/settings/ai`);
    return { ok: true, at: Date.now(), reply: out.text.trim().slice(0, 80) || t("emptyAnswer") };
  } catch (e) {
    return { error: await aiErrorMessage(e) };
  }
}

export async function saveAiInstructionsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getTranslations("studio.ai");
  try {
    const { site } = await requireOrgManager(formData);
    const text = z.string().trim().max(4000, t("instructionsTooLong")).safeParse(formData.get("instructions") ?? "");
    if (!text.success) return { error: text.error.issues[0]?.message };
    const value = text.data || null;
    await db
      .insert(siteSettings)
      .values({ siteId: site.id, aiInstructions: value })
      .onConflictDoUpdate({ target: siteSettings.siteId, set: { aiInstructions: value, updatedAt: new Date() } });
    revalidatePath(`/${site.slug}/settings/ai`);
    return { ok: true, at: Date.now() };
  } catch (e) {
    return { error: await aiErrorMessage(e) };
  }
}

// ---------------------------------------------------------------- inbox ---

const convo = z.object({ id: z.uuid(), hint: z.string().trim().max(500).optional() });

export async function draftReplyAction(_: unknown, formData: FormData): Promise<{ text?: string; error?: string; at: number }> {
  const t = await getTranslations("studio.ai");
  try {
    const { site, user } = await requireSiteFromForm(formData);
    const p = convo.safeParse(Object.fromEntries(formData));
    if (!p.success) return { error: t("invalidConversation"), at: Date.now() };
    const out = await draftReply({ siteId: site.id, conversationId: p.data.id, staffId: user.id, hint: p.data.hint });
    return { text: out.text, at: Date.now() };
  } catch (e) {
    return { error: await aiErrorMessage(e), at: Date.now() };
  }
}

export async function retriageAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getTranslations("studio.ai");
  try {
    const { site } = await requireSiteFromForm(formData);
    const p = convo.safeParse(Object.fromEntries(formData));
    if (!p.success) return { error: t("invalidConversation") };
    const ai = await triageConversation(site.id, p.data.id, { force: true });
    if (!ai) return { error: t("noCustomerMessage") };
    revalidatePath(`/${site.slug}/inbox`);
    return { ok: true, at: Date.now() };
  } catch (e) {
    return { error: await aiErrorMessage(e) };
  }
}
