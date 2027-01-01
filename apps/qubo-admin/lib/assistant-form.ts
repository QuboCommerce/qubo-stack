import type { AssistantSettings } from "@qubo/ai";
import type { FormValues, MergeSpec } from "@/lib/merge";
import type { getTranslations } from "next-intl/server";

type SettingsT = Awaited<ReturnType<typeof getTranslations<"settings">>>;

/** Settings > Assistant. Greeting and disclaimer have one field per site language. */
export function assistantValues(s: AssistantSettings, locales: string[]): FormValues {
  const values: FormValues = {
    enabled: s.enabled ? "on" : "",
    name: s.name,
    persona: s.persona,
    onRequest: s.handover.onRequest ? "on" : "",
    onNoAnswer: s.handover.onNoAnswer ? "on" : "",
    onContact: s.handover.onContact ? "on" : "",
    hours: s.hours,
    maxTurns: String(s.maxTurns),
    pages: [...s.pages].sort(),
  };
  for (const l of locales) {
    values[`greeting_${l}`] = s.greeting[l] ?? "";
    values[`disclaimer_${l}`] = s.disclaimers[l] ?? "";
  }
  return values;
}

export function assistantSpec(t: SettingsT, locales: string[], pageTitles: Map<string, string>): MergeSpec {
  const switchText = (v: unknown) => (v === "on" ? t("fields.on") : t("fields.off"));
  const spec: MergeSpec = {
    enabled: { label: t("assistant.enabled"), format: switchText },
    name: { label: t("assistant.name") },
    persona: { label: t("assistant.persona") },
    onRequest: { label: t("assistant.onRequest"), format: switchText },
    onNoAnswer: { label: t("assistant.onNoAnswer"), format: switchText },
    onContact: { label: t("assistant.onContact"), format: switchText },
    hours: { label: t("assistant.hours") },
    maxTurns: { label: t("assistant.maxTurns") },
    pages: { label: t("assistant.pages"), multi: true, format: (v) => (Array.isArray(v) && v.length ? v.map((id) => pageTitles.get(id) ?? id).join(", ") : t("assistant.noPages")) },
  };
  for (const l of locales) {
    spec[`greeting_${l}`] = { label: `${t("assistant.greeting")} (${l})` };
    spec[`disclaimer_${l}`] = { label: `${t("assistant.disclaimer")} (${l})` };
  }
  return spec;
}
