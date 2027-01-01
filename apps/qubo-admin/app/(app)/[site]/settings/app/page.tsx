import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@qubo/db/client";
import { siteSettings } from "@qubo/db/schema";
import { APP_CATEGORIES, APP_DESCRIPTION_MAX, APP_DISPLAYS, APP_NAME_MAX, APP_ORIENTATIONS, APP_SHORT_NAME_LENGTH, APP_STATUS_BARS, APP_TEXT_MAX, appSettings, appTextKeys } from "@qubo/shared/app";
import { getLiveTheme, listPages } from "@qubo/studio";
import { defineTheme, type Theme } from "@qubo/stylekit";
import { eq } from "drizzle-orm";
import { AppWindow, ChevronDown, Globe, Smartphone } from "lucide-react";
import { saveAppSettingsAction } from "@/app/app-settings-actions";
import { AppIconField } from "@/components/settings/app-icon-field";
import { AppPreview } from "@/components/settings/app-preview";
import { Field, RadioCard, Select, SwitchRow, TextArea, TextInput } from "@/components/settings/controls";
import { ReadOnlyNote, canManage } from "@/components/settings/read-only-note";
import { SettingsForm } from "@/components/settings/settings-form";
import { SettingsGroup, Surface } from "@/components/settings/settings-group";
import { SettingsPage } from "@/components/settings/settings-page";
import { requireSite } from "@/lib/admin";
import { appValues, shortcutField, shortcutSlots, textField } from "@/lib/app-form";
import { formatters } from "@/lib/format";
import { getLocales } from "@/lib/queries";

const displayIcons = { standalone: Smartphone, "minimal-ui": AppWindow, browser: Globe };

async function liveTheme(siteId: string): Promise<Theme | null> {
  const input = await getLiveTheme(siteId);
  try {
    return input && defineTheme(input);
  } catch {
    return null;
  }
}

export default async function AppSettingsPage({ params }: { params: Promise<{ site: string }> }) {
  const { site: slug } = await params;
  const { site, siteId, user } = await requireSite(slug);
  const t = await getTranslations("settings.app");
  const readOnly = !canManage(site.memberRole);
  const [row, localeRows, pages, theme] = await Promise.all([
    db.query.siteSettings.findFirst({ where: eq(siteSettings.siteId, siteId), columns: { app: true } }),
    getLocales(siteId),
    listPages({ siteId, userId: user.id }),
    liveTheme(siteId),
  ]);
  const s = appSettings(row?.app);
  const { localeName } = formatters(await getLocale());
  const codes = localeRows.length ? localeRows.map((l) => l.locale) : [site.locale];
  const locales = codes.map((locale) => ({ locale, name: localeName(locale) }));
  const values = appValues(s, codes);
  const brandIcon = theme?.brand?.mark?.url || theme?.brand?.favicon?.url || undefined;
  const live = pages.filter((p) => p.state === "PUBLISHED");
  /** Published pages, plus the one in use when it is not published any more. */
  const pageOptions = (current: string) =>
    pages
      .filter((p) => p.state === "PUBLISHED" || p.id === current)
      .map((p) => (
        <option key={p.id} value={p.id}>
          {[p.title, p.kind === "app" && t("appScreen"), p.state !== "PUBLISHED" && t("notPublished")].filter(Boolean).join(" · ")}
        </option>
      ));
  const categories = [...new Set<string>([...APP_CATEGORIES, ...s.categories])];

  return (
    <SettingsPage site={site.slug} title={t("title")} description={t("pageDescription")}>
      {readOnly && <ReadOnlyNote />}
      <SettingsForm action={saveAppSettingsAction} readOnly={readOnly} className="space-y-6 @min-[72rem]:space-y-10" noun="settings" base={values} watch={{ table: "site_settings", id: siteId }}>
        <input type="hidden" name="site" value={site.slug} />

        <SettingsGroup title={t("identity")} description={t("identityHelp")}>
          <div className="space-y-4">
            <Surface flush>
              <SwitchRow name="enabled" defaultChecked={s.enabled} label={t("enabled")} description={t("enabledHelp")} />
            </Surface>
            <Surface className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("name")} htmlFor="name" hint={t("nameHint")}>
                  <TextInput id="name" name="name" defaultValue={s.name} maxLength={APP_NAME_MAX} placeholder={site.name} autoComplete="off" />
                </Field>
                <Field label={t("shortName")} htmlFor="shortName" hint={t("shortNameHint", { max: APP_SHORT_NAME_LENGTH })}>
                  <TextInput id="shortName" name="shortName" defaultValue={s.shortName} maxLength={APP_NAME_MAX} autoComplete="off" />
                </Field>
              </div>
              <Field label={t("description")} htmlFor="description">
                <TextArea id="description" name="description" defaultValue={s.description} maxLength={APP_DESCRIPTION_MAX} rows={2} />
              </Field>
            </Surface>
          </div>
        </SettingsGroup>

        <SettingsGroup title={t("icon")} description={t("iconHelp")}>
          <Surface flush className="divide-y">
            <div className="p-4 sm:p-5">
              <AppIconField site={site.slug} siteId={siteId} icon={s.icon} brandIcon={brandIcon} />
            </div>
            <SwitchRow name="maskable" defaultChecked={s.maskable} label={t("maskable")} description={t("maskableHelp")} />
          </Surface>
        </SettingsGroup>

        {theme && (
          <SettingsGroup title={t("preview.title")} description={t("preview.help")}>
            <AppPreview theme={theme} settings={s} locales={locales} siteName={site.name} brandIcon={brandIcon} pages={live.map((p) => p.id)} https={site.url?.startsWith("https:") ?? false} />
          </SettingsGroup>
        )}

        <SettingsGroup title={t("opening")} description={t("openingHelp")}>
          <div className="space-y-4">
            <div role="radiogroup" aria-label={t("display")} className="grid gap-3 sm:grid-cols-3">
              {APP_DISPLAYS.map((v) => {
                const Icon = displayIcons[v];
                return <RadioCard key={v} name="display" value={v} defaultChecked={s.display === v} title={t(`displays.${v}.label`)} description={t(`displays.${v}.help`)} icon={<Icon className="size-4" />} />;
              })}
            </div>
            <Surface className="space-y-4">
              <Field label={t("startPage")} htmlFor="startPage" hint={t("startPageHint")}>
                <Select id="startPage" name="startPage" defaultValue={s.startPage}>
                  <option value="">{t("homePage")}</option>
                  {pageOptions(s.startPage)}
                </Select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("orientation")} htmlFor="orientation">
                  <Select id="orientation" name="orientation" defaultValue={s.orientation}>
                    {APP_ORIENTATIONS.map((v) => (
                      <option key={v} value={v}>
                        {t(`orientations.${v}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("statusBar")} htmlFor="statusBar" hint={t("statusBarHint")}>
                  <Select id="statusBar" name="statusBar" defaultValue={s.statusBar}>
                    {APP_STATUS_BARS.map((v) => (
                      <option key={v} value={v}>
                        {t(`statusBars.${v}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </Surface>
          </div>
        </SettingsGroup>

        <SettingsGroup title={t("shortcuts")} description={t("shortcutsHelp")}>
          <Surface flush className="divide-y">
            {shortcutSlots.map((i) => {
              const shortcut = s.shortcuts[i];
              const id = (k: "name" | "shortName" | "page") => shortcutField(i, k);
              return (
                <fieldset key={i} className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
                  <legend className="sr-only">{t("shortcut", { number: i + 1 })}</legend>
                  <Field label={t("shortcutPage")} htmlFor={id("page")}>
                    <Select id={id("page")} name={id("page")} defaultValue={shortcut?.page ?? ""}>
                      <option value="">{t("noShortcut")}</option>
                      {pageOptions(shortcut?.page ?? "")}
                    </Select>
                  </Field>
                  <Field label={t("shortcutName")} htmlFor={id("name")}>
                    <TextInput id={id("name")} name={id("name")} defaultValue={shortcut?.name} maxLength={APP_NAME_MAX} placeholder={t("pageTitle")} autoComplete="off" />
                  </Field>
                  <Field label={t("shortcutShortName")} htmlFor={id("shortName")}>
                    <TextInput id={id("shortName")} name={id("shortName")} defaultValue={shortcut?.shortName} maxLength={APP_NAME_MAX} autoComplete="off" />
                  </Field>
                </fieldset>
              );
            })}
          </Surface>
        </SettingsGroup>

        <SettingsGroup title={t("categories")} description={t("categoriesHelp")}>
          <Surface>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {categories.map((c) => (
                <label key={c} className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" name="categories" value={c} defaultChecked={s.categories.includes(c)} className="size-4 accent-foreground" />
                  {t.has(`categoryNames.${c}` as never) ? t(`categoryNames.${c}` as never) : c}
                </label>
              ))}
            </div>
          </Surface>
        </SettingsGroup>

        <SettingsGroup title={t("wording")} description={t("wordingHelp")}>
          <Surface flush className="divide-y">
            {locales.map(({ locale, name }, i) => (
              <details key={locale} open={i === 0} className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium hover:bg-accent/40 sm:px-5 [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{name}</span>
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="grid gap-4 p-4 pt-1 sm:p-5 sm:pt-1">
                  {appTextKeys.map((k) => {
                    const id = textField(locale, k);
                    const props = { id, name: id, defaultValue: String(values[id]), lang: locale };
                    return (
                      <Field key={k} label={t(`texts.${k}`)} htmlFor={id}>
                        {["title", "install", "installed", "copyLink"].includes(k) ? <TextInput {...props} maxLength={120} autoComplete="off" /> : <TextArea {...props} maxLength={APP_TEXT_MAX} rows={2} />}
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
