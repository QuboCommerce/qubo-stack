"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { Check, CircleHelp, ExternalLink, PlugZap, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { capability, FEATURE_NEEDS, featureSupport, PROVIDERS, providerById, type Capability, type ModelFeature, type Support } from "@qubo/ai";
import { removeAiSettingsAction, saveAiInstructionsAction, saveAiSettingsAction, testAiAction } from "@/app/ai-actions";
import { Field, Select, SwitchRow, TextArea, TextInput } from "@/components/settings/controls";
import { Surface } from "@/components/settings/settings-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Saved = { provider: string; model: string; baseUrl: string | null; apiKeyHint: string | null; triage: boolean; drafts: boolean; monthlyTokens: number | null } | null;

function Status({ state, pending }: { state: { ok?: boolean; error?: string } | null; pending: boolean }) {
  const t = useTranslations("common");
  if (pending) return null;
  if (state?.error) return <p className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok)
    return (
      <p className="flex items-center gap-1 text-sm text-muted-foreground">
        <Check className="size-4" /> {t("saved")}
      </p>
    );
  return null;
}

const supportKey = (s: Support) => (s === null ? "depends" : s ? "yes" : "no");

function SupportIcon({ support }: { support: Support }) {
  const Icon = support === null ? CircleHelp : support ? Check : X;
  return <Icon className="size-3.5 shrink-0" aria-hidden />;
}

const CAPABILITIES: Capability[] = ["streaming", "tools"];

function Abilities({ provider, model }: { provider: string; model: string }) {
  const t = useTranslations("settings.ai");
  return (
    <div className="space-y-2.5 rounded-lg border p-3 sm:col-span-2" data-testid="ai-abilities">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-[13px] font-medium">{t("abilities")}</p>
        {CAPABILITIES.map((c) => {
          const support = capability(provider, model, c);
          return (
            <Badge key={c} variant={support ? "secondary" : "outline"} className={support ? undefined : "text-muted-foreground"} title={t(`support.${supportKey(support)}`)}>
              <SupportIcon support={support} />
              {t(`capabilities.${c}`)}
              <span className="sr-only">: {t(`support.${supportKey(support)}`)}</span>
            </Badge>
          );
        })}
      </div>
      <ul className="grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
        {(Object.keys(FEATURE_NEEDS) as ModelFeature[]).map((f) => {
          const support = featureSupport(provider, model, f);
          return (
            <li key={f} className="flex flex-wrap items-center gap-x-1.5" data-feature={f} data-support={supportKey(support)}>
              <SupportIcon support={support} />
              <span>{t(`features.${f}`)}</span>
              <span className="text-muted-foreground">
                {f === "composer" && `${t("soon")} · `}
                {t(`support.${f === "composer" && support ? "suitable" : supportKey(support)}`)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">{t("abilitiesHelp")}</p>
    </div>
  );
}

export function AiSettingsForm({ site, saved, readOnly }: { site: string; saved: Saved; readOnly: boolean }) {
  const t = useTranslations("settings.ai");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(saveAiSettingsAction, null);
  const [testState, test, testing] = useActionState(testAiAction, null);
  const [, remove, removing] = useActionState(removeAiSettingsAction, null);
  const [providerId, setProviderId] = useState(saved?.provider ?? "openai");
  const provider = providerById(providerId) ?? PROVIDERS[0];
  const sameProvider = saved?.provider === providerId;
  const [model, setModel] = useState(saved?.model ?? provider.models[0] ?? "");
  const form = useRef<HTMLFormElement>(null);
  // Counts edits, so a test result disappears once the fields it was run with change.
  const [edits, setEdits] = useState(0);
  const [testedAt, setTestedAt] = useState(0);
  const [savedAt, setSavedAt] = useState(saved ? 0 : -1);
  const unsaved = savedAt !== edits || !!state?.error;
  const showTest = !testing && testedAt === edits;
  const providerName = (p: (typeof PROVIDERS)[number]) => (p.baseUrl ? p.label : t("customServer"));

  const pickProvider = (id: string) => {
    setProviderId(id);
    setModel(saved?.provider === id ? saved.model : (providerById(id)?.models[0] ?? ""));
  };
  const save = (e: React.FormEvent<HTMLFormElement>) => {
    // React clears the fields after a form action, and a refused save must not lose the pasted key.
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setSavedAt(edits);
    startTransition(() => action(data));
  };
  const runTest = () => {
    if (!form.current?.reportValidity()) return;
    const data = new FormData(form.current);
    setTestedAt(edits);
    startTransition(() => test(data));
  };

  return (
    <div className="space-y-3">
      <Surface flush>
        <form ref={form} action={action} onSubmit={save} onChange={() => setEdits((n) => n + 1)}>
          <input type="hidden" name="site" value={site} />
          <fieldset disabled={readOnly} className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            <Field label={t("provider")} htmlFor="ai-provider">
              <Select id="ai-provider" name="provider" value={providerId} onChange={(e) => pickProvider(e.target.value)}>
                {PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {providerName(p)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("model")} htmlFor="ai-model" hint={provider.models.length ? t("modelExamples", { models: provider.models.join(", ") }) : t("modelCustom")}>
              <TextInput id="ai-model" name="model" value={model} onChange={(e) => setModel(e.target.value)} list="ai-models" required maxLength={120} autoComplete="off" />
              <datalist id="ai-models">
                {provider.models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
            {!provider.baseUrl && (
              <Field label={t("serverAddress")} htmlFor="ai-base" className="sm:col-span-2" hint={t("serverAddressHint")}>
                <TextInput id="ai-base" name="baseUrl" defaultValue={saved?.baseUrl ?? ""} placeholder="http://localhost:11434/v1" required inputMode="url" autoComplete="off" />
              </Field>
            )}
            <Field
              label={t("apiKey")}
              htmlFor="ai-key"
              className="sm:col-span-2"
              hint={
                <>
                  {t("apiKeyHint", { provider: providerName(provider) })}{" "}
                  {provider.keyUrl && (
                    <a href={provider.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2">
                      {t("getKey")} <ExternalLink className="size-3" />
                    </a>
                  )}
                </>
              }
            >
              <TextInput
                id="ai-key"
                name="apiKey"
                type="password"
                key={`key-${providerId}-${state?.at ?? 0}`}
                placeholder={sameProvider && saved?.apiKeyHint ? t("keySaved", { hint: saved.apiKeyHint }) : provider.keyRequired ? t("keyPaste") : t("keyOptional")}
                autoComplete="off"
                spellCheck={false}
              />
              {sameProvider && saved?.apiKeyHint && !provider.keyRequired && (
                <label className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" name="clearKey" /> {t("removeKey")}
                </label>
              )}
            </Field>
            <Abilities provider={provider.id} model={model} />
            <Field label={t("budget")} htmlFor="ai-budget" hint={t("budgetHint")}>
              <TextInput id="ai-budget" name="monthlyTokens" inputMode="numeric" defaultValue={saved ? (saved.monthlyTokens ?? "") : 2_000_000} placeholder={t("noCap")} />
            </Field>
          </fieldset>
          <fieldset disabled={readOnly} className="divide-y border-t">
            <SwitchRow name="triage" defaultChecked={saved?.triage ?? true} label={t("triage")} description={t("triageHelp")} />
            <SwitchRow name="drafts" defaultChecked={saved?.drafts ?? true} label={t("drafts")} description={t("draftsHelp")} />
          </fieldset>
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 sm:px-5">
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? t("saving") : tCommon("save")}
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={testing} onClick={runTest}>
                <PlugZap className="size-4" />
                {testing ? t("testing") : t("test")}
              </Button>
              <Status state={state} pending={pending} />
              <div aria-live="polite" className="basis-full empty:hidden" data-testid="ai-test-result">
                {showTest && testState?.error && <p className="text-sm break-words text-destructive">{testState.error}</p>}
                {showTest && testState?.ok && (
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Check className="size-4 shrink-0" /> {t("connected", { reply: testState.reply ?? "" })} {unsaved && t("unsaved")}
                  </p>
                )}
              </div>
            </div>
          )}
        </form>
      </Surface>
      {saved && !readOnly && (
        <div className="flex flex-wrap items-center gap-3 px-3 xs:px-0">
          <form
            action={remove}
            onSubmit={(e) => {
              if (!confirm(t("confirmOff"))) e.preventDefault();
            }}
          >
            <input type="hidden" name="site" value={site} />
            <Button type="submit" size="sm" variant="ghost" disabled={removing} className="text-muted-foreground">
              {t("turnOff")}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}

export function AiInstructionsForm({ site, value, readOnly }: { site: string; value: string; readOnly: boolean }) {
  const t = useTranslations("settings.ai");
  const [state, action, pending] = useActionState(saveAiInstructionsAction, null);
  return (
    <Surface flush>
      <form action={action}>
        <input type="hidden" name="site" value={site} />
        <div className="p-4 sm:p-5">
          <TextArea
            name="instructions"
            defaultValue={value}
            disabled={readOnly}
            maxLength={4000}
            rows={7}
            aria-label={t("instructionsLabel")}
            placeholder={t("instructionsPlaceholder")}
          />
        </div>
        {!readOnly && (
          <div className="flex items-center gap-3 border-t px-4 py-3 sm:px-5">
            <Button type="submit" size="sm" variant="outline" disabled={pending}>
              {pending ? t("saving") : t("saveInstructions")}
            </Button>
            <Status state={state} pending={pending} />
          </div>
        )}
      </form>
    </Surface>
  );
}
