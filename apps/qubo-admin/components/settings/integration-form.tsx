"use client";

import { startTransition, useActionState, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { IntegrationField, IntegrationKind } from "@qubo/shared/integrations";
import { removeIntegrationAction, saveIntegrationAction } from "@/app/integration-actions";
import { Field, SwitchRow, TextInput } from "@/components/settings/controls";
import { Surface } from "@/components/settings/settings-group";
import { Button } from "@/components/ui/button";

type Saved = { config: Record<string, unknown>; secretHint: string | null; enabled: boolean; version: string } | null;
type Row = Record<string, string>;

/** Texts keyed by registry names; `messages.test.ts` checks that each one exists. */
function useFieldText(kind: IntegrationKind, field: string) {
  const t = useTranslations("settings.integrations");
  return (key: string) => t(`kinds.${kind}.fields.${field}.${key}` as Parameters<typeof t>[0]);
}

function TextField({ kind, name, value }: { kind: IntegrationKind; name: string; value: unknown }) {
  const text = useFieldText(kind, name);
  const id = `${kind}-${name}`;
  return (
    <Field label={text("label")} htmlFor={id} hint={text("hint")}>
      <TextInput id={id} name={name} defaultValue={typeof value === "string" ? value : ""} required maxLength={300} autoComplete="off" spellCheck={false} />
    </Field>
  );
}

function RowsField({ kind, name, columns, value, readOnly }: { kind: IntegrationKind; name: string; columns: string[]; value: unknown; readOnly: boolean }) {
  const t = useTranslations("settings.integrations");
  const text = useFieldText(kind, name);
  const [rows, setRows] = useState(() => {
    const saved = Array.isArray(value) ? (value as Row[]) : [];
    return (saved.length ? saved : [{} as Row]).map((row, key) => ({ key, row }));
  });
  return (
    <div role="group" aria-label={text("label")} className="space-y-1.5">
      <p className="text-[13px] font-medium">{text("label")}</p>
      {rows.map(({ key, row }, i) => (
        <div key={key} className="flex items-center gap-2">
          {columns.map((c) => (
            <TextInput key={c} name={`${name}.${c}`} defaultValue={row[c] ?? ""} aria-label={text(`columns.${c}`)} placeholder={text(`columns.${c}`)} maxLength={300} autoComplete="off" spellCheck={false} />
          ))}
          {!readOnly && rows.length > 1 && (
            <Button type="button" size="icon-sm" variant="ghost" aria-label={t("removeRow", { number: i + 1 })} onClick={() => setRows(rows.filter((r) => r.key !== key))}>
              <X className="size-4" />
            </Button>
          )}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">{text("hint")}</p>
      {!readOnly && (
        <Button type="button" size="sm" variant="outline" onClick={() => setRows([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, row: {} }])}>
          <Plus className="size-4" /> {t("addRow")}
        </Button>
      )}
    </div>
  );
}

export function IntegrationForm({
  site,
  kind,
  label,
  secret,
  fields,
  saved,
  readOnly,
}: {
  site: string;
  kind: IntegrationKind;
  label: string;
  secret: boolean;
  fields: IntegrationField[];
  saved: Saved;
  readOnly: boolean;
}) {
  const t = useTranslations("settings.integrations");
  const tCommon = useTranslations("common");
  const [state, save, saving] = useActionState(saveIntegrationAction, null);
  const [removeState, remove, removing] = useActionState(removeIntegrationAction, null);
  const pending = saving || removing;
  const error = state?.error ?? removeState?.error;

  return (
    <Surface flush>
      <form
        // Not `action={save}`: React would then reset the form, losing what was typed when a save is refused.
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startTransition(() => save(data));
        }}
      >
        <input type="hidden" name="site" value={site} />
        <input type="hidden" name="kind" value={kind} />
        <fieldset key={saved?.version ?? "new"} disabled={readOnly}>
          <SwitchRow name="enabled" defaultChecked={saved?.enabled ?? false} label={t("enabled")} description={t("enabledHelp")} />
          <div className="grid gap-4 border-t p-4 sm:p-5">
            {fields.map(({ name, columns }) =>
              columns ? (
                <RowsField key={name} kind={kind} name={name} columns={columns} value={saved?.config[name]} readOnly={readOnly} />
              ) : (
                <TextField key={name} kind={kind} name={name} value={saved?.config[name]} />
              ),
            )}
            {secret && (
              <Field label={t("apiKey")} htmlFor={`${kind}-secret`} hint={t("apiKeyHint", { provider: label })}>
                <TextInput
                  id={`${kind}-secret`}
                  name="secret"
                  type="password"
                  placeholder={saved?.secretHint ? t("keySaved", { hint: saved.secretHint }) : t("keyPaste")}
                  required={!saved?.secretHint}
                  maxLength={500}
                  autoComplete="off"
                  spellCheck={false}
                />
              </Field>
            )}
          </div>
        </fieldset>
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 sm:px-5">
            <Button type="submit" size="sm" disabled={pending}>
              {saving ? t("saving") : tCommon("save")}
            </Button>
            {saved && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                className="text-muted-foreground"
                onClick={() => {
                  if (!confirm(t("confirmRemove", { name: label }))) return;
                  const data = new FormData();
                  data.set("site", site);
                  data.set("kind", kind);
                  startTransition(() => remove(data));
                }}
              >
                {t("remove")}
              </Button>
            )}
            <div role="status">
              {!pending && error && <p className="text-sm text-destructive">{error}</p>}
              {!pending && !error && saved && state?.ok && (
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <Check className="size-4" /> {tCommon("saved")}
                </p>
              )}
            </div>
          </div>
        )}
      </form>
    </Surface>
  );
}
