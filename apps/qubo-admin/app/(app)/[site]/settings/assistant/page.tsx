import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { assistantSettings, localeText } from "@qubo/ai";
import { db } from "@qubo/db/client";
import { page, siteSettings } from "@qubo/db/schema";
import { assistantReadiness } from "@qubo/inbox/assistant";
import { KNOWLEDGE_LIMITS, listKnowledge } from "@qubo/studio";
import { and, asc, eq } from "drizzle-orm";
import { Bot } from "lucide-react";
import { saveAssistantAction } from "@/app/assistant-actions";
import { AssistantKnowledge } from "@/components/settings/assistant-knowledge";
import { AssistantTestChat } from "@/components/settings/assistant-test-chat";
import { Field, SwitchRow, TextArea, TextInput } from "@/components/settings/controls";
import { ReadOnlyNote, canManage } from "@/components/settings/read-only-note";
import { SettingsForm } from "@/components/settings/settings-form";
import { SettingsGroup, Surface } from "@/components/settings/settings-group";
import { SettingsPage } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { requireSite } from "@/lib/admin";
import { assistantValues } from "@/lib/form-specs";
import { formatters } from "@/lib/format";
import { getLocales } from "@/lib/queries";

export default async function AssistantSettingsPage({ params }: { params: Promise<{ site: string }> }) {
  const t = await getTranslations("settings.assistant");
  const { site: slug } = await params;
  const { site, siteId } = await requireSite(slug);
  if (!(site.capabilities ?? []).includes("leads")) notFound();
  const readOnly = !canManage(site.memberRole);
  const readiness = await assistantReadiness(site.organizationId);

  // Why visitors get plain live chat, whatever is saved below.
  const blocked = readiness !== "ready" && (
    <Surface className="flex flex-col items-start gap-3">
      <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
        <Bot className="size-4" />
      </span>
      <div>
        <p className="text-sm font-medium">{t(`${readiness}.title`)}</p>
        <p className="mt-1 max-w-prose text-[13px] text-muted-foreground">{t(`${readiness}.description`)}</p>
      </div>
      <Button asChild size="sm" variant="outline">
        <Link href={`/${site.slug}/settings/${readiness === "not_entitled" ? "portal" : "ai"}`}>{t(`${readiness}.cta`)}</Link>
      </Button>
    </Surface>
  );
  if (readiness === "not_entitled")
    return (
      <SettingsPage site={site.slug} title={t("title")} description={t("description")}>
        {blocked}
      </SettingsPage>
    );

  const [settings, localeRows, pages, entries] = await Promise.all([
    db.query.siteSettings.findFirst({ where: eq(siteSettings.siteId, siteId), columns: { assistant: true } }),
    getLocales(siteId),
    db
      .select({ id: page.id, title: page.title, slug: page.slug })
      .from(page)
      .where(and(eq(page.siteId, siteId), eq(page.state, "PUBLISHED")))
      .orderBy(asc(page.title)),
    listKnowledge(siteId),
  ]);
  const s = assistantSettings(settings?.assistant);
  const locales = localeRows.length ? localeRows.map((l) => l.locale) : [site.locale];
  const { localeName } = formatters(await getLocale());
  const several = locales.length > 1;

  return (
    <SettingsPage site={site.slug} title={t("title")} description={t("description")}>
      {readOnly && <ReadOnlyNote />}
      <div className="space-y-6 @min-[72rem]:space-y-10">
        {blocked}
        <SettingsForm action={saveAssistantAction} readOnly={readOnly} className="space-y-6 @min-[72rem]:space-y-10" noun="settings" base={assistantValues(s, locales)} watch={{ table: "site_settings", id: siteId }}>
          <input type="hidden" name="site" value={site.slug} />

          <SettingsGroup title={t("general")} description={t("generalHelp")}>
            <Surface flush className="divide-y">
              <SwitchRow name="enabled" defaultChecked={s.enabled} label={t("enabled")} description={t("enabledHelp")} />
              <div className="space-y-4 p-4 sm:p-5">
                <Field label={t("name")} htmlFor="name" hint={t("nameHint")}>
                  <TextInput id="name" name="name" defaultValue={s.name} required maxLength={60} autoComplete="off" />
                </Field>
                <Field label={t("persona")} htmlFor="persona" hint={t("personaHint")}>
                  <TextArea id="persona" name="persona" defaultValue={s.persona} maxLength={4000} rows={5} />
                </Field>
                <Field label={t("hours")} htmlFor="hours" hint={t("hoursHint")}>
                  <TextInput id="hours" name="hours" defaultValue={s.hours} maxLength={300} autoComplete="off" />
                </Field>
              </div>
            </Surface>
          </SettingsGroup>

          <SettingsGroup title={t("texts")} description={t("textsHelp")}>
            <Surface className="space-y-4">
              {locales.map((l) => (
                <Field key={l} label={several ? `${t("greeting")} (${localeName(l)})` : t("greeting")} htmlFor={`greeting_${l}`}>
                  <TextArea id={`greeting_${l}`} name={`greeting_${l}`} defaultValue={s.greeting[l] ?? ""} maxLength={500} rows={2} lang={l} />
                </Field>
              ))}
              {locales.map((l) => (
                <Field key={l} label={several ? `${t("disclaimer")} (${localeName(l)})` : t("disclaimer")} htmlFor={`disclaimer_${l}`} hint={l === locales.at(-1) ? t("disclaimerHint") : undefined}>
                  <TextArea id={`disclaimer_${l}`} name={`disclaimer_${l}`} defaultValue={s.disclaimers[l] ?? ""} maxLength={500} rows={2} lang={l} />
                </Field>
              ))}
            </Surface>
          </SettingsGroup>

          <SettingsGroup title={t("handover")} description={t("handoverHelp")}>
            <Surface flush className="divide-y">
              <SwitchRow name="onRequest" defaultChecked={s.handover.onRequest} label={t("onRequest")} description={t("onRequestHelp")} />
              <SwitchRow name="onNoAnswer" defaultChecked={s.handover.onNoAnswer} label={t("onNoAnswer")} />
              <SwitchRow name="onContact" defaultChecked={s.handover.onContact} label={t("onContact")} />
              <div className="p-4 sm:p-5">
                <Field label={t("maxTurns")} htmlFor="maxTurns" hint={t("maxTurnsHint")}>
                  <TextInput id="maxTurns" name="maxTurns" type="number" min={1} max={100} step={1} required defaultValue={s.maxTurns} className="w-28" />
                </Field>
              </div>
            </Surface>
          </SettingsGroup>

          {pages.length > 0 && (
            <SettingsGroup title={t("pages")} description={t("pagesHelp")}>
              <Surface flush className="max-h-80 divide-y overflow-y-auto">
                {pages.map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm hover:bg-accent/40 sm:px-5">
                    <input type="checkbox" name="pages" value={p.id} defaultChecked={s.pages.includes(p.id)} className="size-4 accent-foreground" />
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                    <span className="max-w-[45%] truncate text-xs text-muted-foreground">/{p.slug.replace(/^\//, "")}</span>
                  </label>
                ))}
              </Surface>
            </SettingsGroup>
          )}
        </SettingsForm>

        <SettingsGroup title={t("knowledge")} description={t("knowledgeHelp")}>
          <AssistantKnowledge
            site={site.slug}
            readOnly={readOnly}
            locales={locales}
            limits={{ title: KNOWLEDGE_LIMITS.title, body: KNOWLEDGE_LIMITS.body }}
            entries={entries.map((e) => ({ id: e.id, locale: e.locale, title: e.title, body: e.body, source: e.source, enabled: e.enabled }))}
          />
        </SettingsGroup>

        {readiness === "ready" && !readOnly && (
          <SettingsGroup title={t("test")} description={t("testHelp")}>
            <AssistantTestChat site={site.slug} locales={locales} greeting={localeText(s.greeting, locales[0]!, locales[0]!)} />
          </SettingsGroup>
        )}
      </div>
    </SettingsPage>
  );
}
