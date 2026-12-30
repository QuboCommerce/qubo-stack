"use server";

import { assistantSettings, type AssistantSettings, type HandoverReason } from "@qubo/ai";
import { AiError } from "@qubo/ai/server";
import { db } from "@qubo/db/client";
import { page, siteLocale, siteSettings } from "@qubo/db/schema";
import { testAnswer } from "@qubo/inbox/assistant";
import { deleteKnowledge, KNOWLEDGE_LIMITS, NotFoundError, notifyRevalidate, saveKnowledge, setKnowledgeEnabled, syncKnowledge, type SyncResult } from "@qubo/studio";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { requireSiteFromForm } from "@/lib/admin";
import { emitEntity } from "@/lib/events";
import { assistantSpec, assistantValues } from "@/lib/form-specs";
import { RACE, reconcile, unchangedSince } from "@/lib/merge-server";

async function requireManager(formData: FormData) {
  const ctx = await requireSiteFromForm(formData);
  if (ctx.site.memberRole !== "OWNER" && ctx.site.memberRole !== "ADMIN") throw new Error((await getTranslations("settings"))("actions.noPermission"));
  return ctx;
}

const managerOf = (slug: string) => {
  const fd = new FormData();
  fd.set("site", slug);
  return requireManager(fd);
};

const filled = (texts: Record<string, string>) => Object.fromEntries(Object.entries(texts).filter(([, v]) => v));

/** Settings > Assistant: who it is, what it says and when it asks for a person. */
export async function saveAssistantAction(_prev: ActionState, submitted: FormData): Promise<ActionState> {
  const t = await getTranslations("settings");
  try {
    const { siteId, site } = await requireManager(submitted);
    const [row, localeRows, pages] = await Promise.all([
      db.query.siteSettings.findFirst({ where: eq(siteSettings.siteId, siteId) }),
      db.select({ locale: siteLocale.locale }).from(siteLocale).where(eq(siteLocale.siteId, siteId)),
      db.select({ id: page.id, title: page.title }).from(page).where(eq(page.siteId, siteId)),
    ]);
    const locales = localeRows.length ? localeRows.map((l) => l.locale) : [site.locale];
    const current = assistantSettings(row?.assistant);
    const r = await reconcile(submitted, assistantSpec(t, locales, new Map(pages.map((p) => [p.id, p.title]))), assistantValues(current, locales), { siteId, table: "site_settings", id: siteId });
    if ("conflict" in r) return { conflict: r.conflict };
    const get = (name: string) => String(r.formData.get(name) ?? "").trim();
    const on = (name: string) => get(name) === "on";
    const known = new Set(pages.map((p) => p.id));
    const parsed = z
      .object({
        name: z.string().min(1, t("assistant.errors.name")).max(60),
        persona: z.string().max(4000),
        hours: z.string().max(300),
        maxTurns: z.coerce.number(t("assistant.errors.maxTurns")).int(t("assistant.errors.maxTurns")).min(1, t("assistant.errors.maxTurns")).max(100, t("assistant.errors.maxTurns")),
        texts: z.array(z.string().max(500)),
      })
      .safeParse({
        name: get("name"),
        persona: get("persona"),
        hours: get("hours"),
        maxTurns: get("maxTurns"),
        texts: locales.flatMap((l) => [get(`greeting_${l}`), get(`disclaimer_${l}`)]),
      });
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t("actions.checkFields") };
    const { name, persona, hours, maxTurns } = parsed.data;
    const assistant: AssistantSettings = {
      enabled: on("enabled"),
      name,
      persona,
      hours,
      maxTurns,
      // Texts of a language that is switched off for now are kept.
      greeting: filled({ ...current.greeting, ...Object.fromEntries(locales.map((l) => [l, get(`greeting_${l}`)])) }),
      disclaimers: filled({ ...current.disclaimers, ...Object.fromEntries(locales.map((l) => [l, get(`disclaimer_${l}`)])) }),
      handover: { onRequest: on("onRequest"), onNoAnswer: on("onNoAnswer"), onContact: on("onContact") },
      pages: r.formData.getAll("pages").map(String).filter((id) => known.has(id)),
    };
    const values = { assistant, updatedAt: new Date() };
    if (row) {
      const saved = await db
        .update(siteSettings)
        .set(values)
        .where(and(eq(siteSettings.siteId, siteId), unchangedSince(siteSettings.updatedAt, row.updatedAt)))
        .returning({ id: siteSettings.id });
      if (!saved.length) return { error: RACE };
    } else {
      const saved = await db.insert(siteSettings).values({ siteId, ...values }).onConflictDoNothing().returning({ id: siteSettings.id });
      if (!saved.length) return { error: RACE };
    }
    await emitEntity(siteId, "site_settings", siteId);
    // The widget reads its assistant from the cached layout of every page.
    await notifyRevalidate(site.slug, []);
    revalidatePath(`/${site.slug}`, "layout");
    return { ok: true, at: Date.now() };
  } catch (e) {
    return { error: e instanceof Error ? e.message : t("actions.generic") };
  }
}

export type KnowledgeResult = { ok: true; synced?: SyncResult } | { ok: false; error: string };

async function onKnowledge(slug: string, run: (scope: { siteId: string; userId: string }) => Promise<SyncResult | void>): Promise<KnowledgeResult> {
  const t = await getTranslations("settings");
  try {
    const { siteId, site, user } = await managerOf(slug);
    const synced = (await run({ siteId, userId: user.id })) ?? undefined;
    revalidatePath(`/${site.slug}/settings/assistant`);
    return { ok: true, synced };
  } catch (e) {
    return { ok: false, error: e instanceof NotFoundError ? t("assistant.errors.gone") : e instanceof Error && e.message ? e.message : t("actions.generic") };
  }
}

const entrySchema = z.object({
  id: z.uuid().nullable(),
  locale: z.string().max(12).nullable(),
  title: z.string().trim().min(1).max(KNOWLEDGE_LIMITS.title),
  body: z.string().trim().min(1).max(KNOWLEDGE_LIMITS.body),
});

export async function saveKnowledgeAction(slug: string, input: z.input<typeof entrySchema>): Promise<KnowledgeResult> {
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: (await getTranslations("settings.assistant.errors"))("entry", { title: KNOWLEDGE_LIMITS.title, body: KNOWLEDGE_LIMITS.body }) };
  return onKnowledge(slug, async (scope) => void (await saveKnowledge(scope, parsed.data)));
}

export async function setKnowledgeEnabledAction(slug: string, id: string, enabled: boolean): Promise<KnowledgeResult> {
  return onKnowledge(slug, (scope) => setKnowledgeEnabled(scope, z.uuid().parse(id), enabled === true));
}

export async function deleteKnowledgeAction(slug: string, id: string): Promise<KnowledgeResult> {
  return onKnowledge(slug, (scope) => deleteKnowledge(scope, z.uuid().parse(id)));
}

/** Imports from the site using the pages chosen in the saved settings. */
export async function syncKnowledgeAction(slug: string): Promise<KnowledgeResult> {
  return onKnowledge(slug, async (scope) => {
    const [row] = await db.select({ assistant: siteSettings.assistant }).from(siteSettings).where(eq(siteSettings.siteId, scope.siteId)).limit(1);
    return syncKnowledge(scope, assistantSettings(row?.assistant).pages);
  });
}

const transcript = z.array(z.object({ from: z.enum(["customer", "ai"]), body: z.string().trim().min(1).max(4000) })).min(1).max(20);

export type TestResult = { ok: true; text: string; handover: HandoverReason | null; used: string[] } | { ok: false; error: string };

export async function testAssistantAction(slug: string, messages: { from: "customer" | "ai"; body: string }[], locale: string | null): Promise<TestResult> {
  const t = await getTranslations("settings");
  try {
    const { siteId } = await managerOf(slug);
    const parsed = transcript.safeParse(messages);
    if (!parsed.success) return { ok: false, error: t("actions.checkFields") };
    return { ok: true, ...(await testAnswer(siteId, parsed.data, locale)) };
  } catch (e) {
    // AiError messages come from @qubo/ai and are not translated yet.
    return { ok: false, error: e instanceof AiError || e instanceof Error ? e.message : t("actions.generic") };
  }
}
