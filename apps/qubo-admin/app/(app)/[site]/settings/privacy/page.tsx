import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@qubo/db/client";
import { getIntegration } from "@qubo/db/integrations";
import { page, siteSettings } from "@qubo/db/schema";
import { CONSENT_CHOICES, CONSENT_POSITIONS, CONSENT_STYLES, CONSENT_TEXT_MAX, consentSettings, consentTextPaths } from "@qubo/shared/consent";
import { getLiveTheme } from "@qubo/studio";
import { defineTheme, type Theme } from "@qubo/stylekit";
import { and, asc, eq } from "drizzle-orm";
import { ChevronDown, PanelBottom, PictureInPicture2, SquareStack } from "lucide-react";
import { savePrivacyAction } from "@/app/privacy-actions";
import { ConsentPreview } from "@/components/settings/consent-preview";
import { Field, RadioCard, Select, SwitchRow, TextArea, TextInput } from "@/components/settings/controls";
import { ReadOnlyNote, canManage } from "@/components/settings/read-only-note";
import { SettingsForm } from "@/components/settings/settings-form";
import { SettingsGroup, Surface } from "@/components/settings/settings-group";
import { SettingsPage } from "@/components/settings/settings-page";
import { requireSite } from "@/lib/admin";
import { consentValues, linkField, textField } from "@/lib/consent-form";
import { formatters } from "@/lib/format";
import { getLocales } from "@/lib/queries";

const styleIcons = { bar: PanelBottom, card: PictureInPicture2, modal: SquareStack };

async function liveTheme(siteId: string): Promise<Theme | null> {
  const input = await getLiveTheme(siteId);
  try {
    return input && defineTheme(input);
  } catch {
    return null;
  }
}

export default async function PrivacySettingsPage({ params }: { params: Promise<{ site: string }> }) {
  const { site: slug } = await params;
  const { site, siteId } = await requireSite(slug);
  const t = await getTranslations("settings.privacy");
  const readOnly = !canManage(site.memberRole);
  const [row, localeRows, pages, theme, ga4] = await Promise.all([
    db.query.siteSettings.findFirst({ where: eq(siteSettings.siteId, siteId), columns: { consent: true } }),
    getLocales(siteId),
    db
      .select({ title: page.title, slug: page.slug })
      .from(page)
      .where(and(eq(page.siteId, siteId), eq(page.state, "PUBLISHED")))
      .orderBy(asc(page.title)),
    liveTheme(siteId),
    getIntegration(siteId, "ga4"),
  ]);
  const s = consentSettings(row?.consent);
  const { localeName } = formatters(await getLocale());
  const codes = localeRows.length ? localeRows.map((l) => l.locale) : [site.locale];
  const locales = codes.map((locale) => ({ locale, name: localeName(locale) }));
  const values = consentValues(s, codes);
  const policies = pages.map((p) => ({ value: `page:${p.slug}`, label: p.title }));
  const policy = linkField(s.policyLink);
  // A page that was unpublished, or an address set by an import: kept until someone picks another.
  if (policy && !policies.some((p) => p.value === policy)) policies.push({ value: policy, label: s.policyLink!.value });

  return (
    <SettingsPage site={site.slug} title={t("title")} description={t("description")}>
      {readOnly && <ReadOnlyNote />}
      <SettingsForm action={savePrivacyAction} readOnly={readOnly} className="space-y-6 @min-[72rem]:space-y-10" noun="settings" base={values} watch={{ table: "site_settings", id: siteId }}>
        <input type="hidden" name="site" value={site.slug} />

        <SettingsGroup title={t("banner")} description={t("bannerHelp")}>
          <Surface flush className="divide-y">
            <SwitchRow name="enabled" defaultChecked={s.enabled} label={t("enabled")} description={t("enabledHelp")} />
            {CONSENT_CHOICES.map((c) => (
              <SwitchRow key={c} name={c} defaultChecked={s.categories[c]} label={t(`categories.${c}.label`)} description={t(`categories.${c}.help`)} />
            ))}
            {ga4 && !(s.enabled && s.categories.analytics) && (
              <p role="note" className="bg-warning/10 px-4 py-3 text-[13px] sm:px-5">
                {t("analyticsOff")}{" "}
                <Link href={`/${site.slug}/settings/integrations`} className="font-medium underline underline-offset-2">
                  {t("integrations")}
                </Link>
              </p>
            )}
          </Surface>
        </SettingsGroup>

        <SettingsGroup title={t("look")} description={t("lookHelp")}>
          <div className="space-y-4">
            <div role="radiogroup" aria-label={t("style")} className="grid gap-3 sm:grid-cols-3">
              {CONSENT_STYLES.map((v) => {
                const Icon = styleIcons[v];
                return <RadioCard key={v} name="style" value={v} defaultChecked={s.style === v} title={t(`styles.${v}.label`)} description={t(`styles.${v}.help`)} icon={<Icon className="size-4" />} />;
              })}
            </div>
            <Surface className="space-y-4">
              <Field label={t("position")} htmlFor="position" hint={t("positionHint")}>
                <Select id="position" name="position" defaultValue={s.position}>
                  {CONSENT_POSITIONS.map((p) => (
                    <option key={p} value={p}>
                      {t(`positions.${p}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("policy")} htmlFor="policy" hint={t("policyHint")}>
                <Select id="policy" name="policy" defaultValue={policy}>
                  <option value="">{t("noPolicy")}</option>
                  {policies.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </Surface>
          </div>
        </SettingsGroup>

        {theme && (
          <SettingsGroup title={t("preview.title")} description={t("preview.help")}>
            <ConsentPreview theme={theme} settings={s} locales={locales} />
          </SettingsGroup>
        )}

        <SettingsGroup title={t("wording")} description={t("wordingHelp")}>
          <Surface flush className="divide-y">
            {locales.map(({ locale, name }, i) => (
              <details key={locale} open={i === 0} className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium hover:bg-accent/40 sm:px-5 [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{name}</span>
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="grid gap-4 p-4 pt-1 sm:p-5 sm:pt-1">
                  {consentTextPaths.map((p) => {
                    const id = textField(locale, p);
                    const long = p === "body" || p === "placeholderBody" || p.startsWith("categoryHelp");
                    const props = { id, name: id, defaultValue: String(values[id]), lang: locale };
                    return (
                      <Field key={p} label={t(`texts.${p}`)} htmlFor={id}>
                        {long ? <TextArea {...props} maxLength={CONSENT_TEXT_MAX} rows={2} /> : <TextInput {...props} maxLength={120} autoComplete="off" />}
                      </Field>
                    );
                  })}
                </div>
              </details>
            ))}
          </Surface>
        </SettingsGroup>
      </SettingsForm>
    </SettingsPage>
  );
}
