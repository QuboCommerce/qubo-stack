import { APP_SHORTCUTS_MAX, appSettings, appTextDefaults, appTextKeys, sparseAppTexts, type AppIcon, type AppSettings } from "@qubo/shared/app";
import type { FormValues, MergeSpec } from "@/lib/merge";
import type { getTranslations } from "next-intl/server";

type AppT = Awaited<ReturnType<typeof getTranslations<"settings.app">>>;

const switches = ["enabled", "maskable"] as const;
const lines = ["name", "shortName", "description"] as const;
export const textField = (locale: string, key: string) => `text_${locale}_${key}`;
export const shortcutField = (i: number, key: "name" | "shortName" | "page") => `shortcut_${i}_${key}`;
export const shortcutSlots = Array.from({ length: APP_SHORTCUTS_MAX }, (_, i) => i);

/** The picked icon as one form field. The key order is fixed, so equal icons compare as equal. */
export const iconField = (icon: AppIcon | null) => (icon ? JSON.stringify({ assetId: icon.assetId, url: icon.url, width: icon.width, height: icon.height }) : "");

export function readIcon(value: string): AppIcon | null {
  try {
    return value ? appSettings({ icon: JSON.parse(value) }).icon : null;
  } catch {
    return null;
  }
}

/** Field values of Settings > App, as its form renders and submits them. */
export function appValues(s: AppSettings, locales: string[]): FormValues {
  const values: FormValues = {
    enabled: s.enabled ? "on" : "",
    maskable: s.maskable ? "on" : "",
    name: s.name,
    shortName: s.shortName,
    description: s.description,
    display: s.display,
    orientation: s.orientation,
    statusBar: s.statusBar,
    startPage: s.startPage,
    categories: [...s.categories].sort(),
    icon: iconField(s.icon),
  };
  for (const i of shortcutSlots) for (const k of ["name", "shortName", "page"] as const) values[shortcutField(i, k)] = s.shortcuts[i]?.[k] ?? "";
  for (const l of locales) for (const k of appTextKeys) values[textField(l, k)] = s.texts[l]?.[k] || appTextDefaults(l)[k];
  return values;
}

export function appSpec(t: AppT, locales: string[], pageTitles: ReadonlyMap<string, string>): MergeSpec {
  const pageName = (v: unknown) => (v ? (pageTitles.get(String(v)) ?? String(v)) : t("homePage"));
  const spec: MergeSpec = {
    display: { label: t("display"), format: (v) => t(`displays.${v as AppSettings["display"]}.label`) },
    orientation: { label: t("orientation"), format: (v) => t(`orientations.${v as AppSettings["orientation"]}`) },
    statusBar: { label: t("statusBar"), format: (v) => t(`statusBars.${v as AppSettings["statusBar"]}`) },
    startPage: { label: t("startPage"), format: pageName },
    categories: { label: t("categories"), multi: true, format: (v) => [v].flat().map((c) => (t.has(`categoryNames.${c}` as never) ? t(`categoryNames.${c}` as never) : c)).join(", ") },
    icon: { label: t("icon"), format: (v) => (v ? t("ownIcon") : t("brandIcon")) },
  };
  for (const s of switches) spec[s] = { label: t(s), format: (v) => (v === "on" ? t("on") : t("off")) };
  for (const l of lines) spec[l] = { label: t(l) };
  for (const i of shortcutSlots) {
    spec[shortcutField(i, "page")] = { label: `${t("shortcut", { number: i + 1 })}: ${t("shortcutPage")}`, format: (v) => (v ? pageName(v) : t("noShortcut")) };
    spec[shortcutField(i, "name")] = { label: `${t("shortcut", { number: i + 1 })}: ${t("shortcutName")}` };
    spec[shortcutField(i, "shortName")] = { label: `${t("shortcut", { number: i + 1 })}: ${t("shortcutShortName")}` };
  }
  for (const l of locales) for (const k of appTextKeys) spec[textField(l, k)] = { label: `${t(`texts.${k}`)} (${l})` };
  return spec;
}

/**
 * Settings from a posted form; texts of a language that is switched off for now are kept.
 * A shortcut without a name takes the title of its page.
 */
export function appFromForm(form: FormData, locales: string[], current: AppSettings, pageTitles?: ReadonlyMap<string, string>): AppSettings {
  const get = (name: string) => String(form.get(name) ?? "").trim();
  return appSettings({
    enabled: get("enabled") === "on",
    maskable: get("maskable") === "on",
    name: get("name"),
    shortName: get("shortName"),
    description: get("description"),
    display: get("display"),
    orientation: get("orientation"),
    statusBar: get("statusBar"),
    startPage: get("startPage"),
    categories: form.getAll("categories").map(String),
    icon: readIcon(get("icon")),
    shortcuts: shortcutSlots.map((i) => {
      const page = get(shortcutField(i, "page"));
      return { page, name: get(shortcutField(i, "name")) || (pageTitles?.get(page) ?? ""), shortName: get(shortcutField(i, "shortName")) };
    }),
    texts: { ...current.texts, ...Object.fromEntries(locales.map((l) => [l, sparseAppTexts(l, (k) => get(textField(l, k)))])) },
  });
}
