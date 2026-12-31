import { consentTextDefaults, consentTextPaths, consentSettings, sparseConsentTexts, textAt, type ConsentSettings } from "@qubo/shared/consent";
import type { FormValues, MergeSpec } from "@/lib/merge";
import type { getTranslations } from "next-intl/server";

type PrivacyT = Awaited<ReturnType<typeof getTranslations<"settings.privacy">>>;

const switches = ["enabled", "functional", "analytics", "marketing"] as const;
export const textField = (locale: string, path: string) => `text_${locale}_${path}`;
export const linkField = (link: ConsentSettings["policyLink"]) => (link ? `${link.kind}:${link.value}` : "");

/** Field values of Settings > Privacy, as its form renders and submits them. */
export function consentValues(s: ConsentSettings, locales: string[]): FormValues {
  const values: FormValues = {
    enabled: s.enabled ? "on" : "",
    functional: s.categories.functional ? "on" : "",
    analytics: s.categories.analytics ? "on" : "",
    marketing: s.categories.marketing ? "on" : "",
    style: s.style,
    position: s.position,
    policy: linkField(s.policyLink),
  };
  for (const l of locales) {
    const defaults = consentTextDefaults(l);
    for (const p of consentTextPaths) values[textField(l, p)] = textAt(s.texts[l] ?? {}, p) || textAt(defaults, p);
  }
  return values;
}

export function consentSpec(t: PrivacyT, locales: string[], pageTitles: Map<string, string>): MergeSpec {
  const spec: MergeSpec = {
    style: { label: t("style"), format: (v) => t(`styles.${v as ConsentSettings["style"]}.label`) },
    position: { label: t("position"), format: (v) => t(`positions.${v as ConsentSettings["position"]}`) },
    policy: { label: t("policy"), format: (v) => (v ? (pageTitles.get(String(v)) ?? String(v)) : t("noPolicy")) },
  };
  for (const s of switches) spec[s] = { label: s === "enabled" ? t("enabled") : t(`categories.${s}.label`), format: (v) => (v === "on" ? t("on") : t("off")) };
  for (const l of locales) for (const p of consentTextPaths) spec[textField(l, p)] = { label: `${t(`texts.${p}`)} (${l})` };
  return spec;
}

/** Settings from a posted form; texts of a language that is switched off for now are kept. */
export function consentFromForm(form: FormData, locales: string[], current: ConsentSettings): ConsentSettings {
  const get = (name: string) => String(form.get(name) ?? "").trim();
  const [kind, ...rest] = get("policy").split(":");
  return consentSettings({
    enabled: get("enabled") === "on",
    categories: { functional: get("functional") === "on", analytics: get("analytics") === "on", marketing: get("marketing") === "on" },
    style: get("style"),
    position: get("position"),
    policyLink: rest.length ? { kind, value: rest.join(":") } : null,
    texts: { ...current.texts, ...Object.fromEntries(locales.map((l) => [l, sparseConsentTexts(l, (p) => get(textField(l, p)))])) },
  });
}
