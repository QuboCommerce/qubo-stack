"use client";

import { FieldLabel, type Field } from "@puckeditor/core";
import { linkActions, linkKinds, type FieldAdapters, type LinkAction, type LinkKind, type LinkValue } from "@qubo/blocks";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

/** Kinds that take the same thing, so switching between them keeps what was typed. */
const family = (kind: LinkKind) => (kind === "phone" || kind === "whatsapp" ? "number" : kind);
const inputMode: Partial<Record<LinkKind, "tel" | "email" | "url">> = { phone: "tel", whatsapp: "tel", email: "email", url: "url" };

export const linkFieldAdapter: NonNullable<FieldAdapters["link"]> = (def) =>
  ({
    type: "custom",
    label: def.meta.label,
    render: ({ value, onChange, readOnly, id }) => (
      <LinkField id={id} label={def.meta.label} value={(value as LinkValue | null) ?? { kind: "url", value: "" }} onChange={onChange} readOnly={readOnly} />
    ),
  }) satisfies Field;

export function LinkField({ id, label, value, onChange, readOnly }: { id: string; label: string; value: LinkValue; onChange: (v: LinkValue) => void; readOnly?: boolean }) {
  const t = useTranslations("studio.link");
  const { kind } = value;
  const action = kind === "action" ? ((value.value || "share") as LinkAction) : null;
  const arg = kind === "whatsapp" ? "message" : action === "copy" ? "copy" : action === "share" ? "share" : null;
  const hint = action ? t(`actionHints.${action}`) : kind === "whatsapp" || kind === "maps" || kind === "anchor" ? t(`hints.${kind}`) : null;

  const setKind = (next: LinkKind) => {
    if (next === kind) return;
    onChange({ kind: next, value: next === "action" ? "share" : family(next) === family(kind) ? value.value : "", ...(value.newTab && next !== "action" ? { newTab: true } : {}) });
  };
  const setArg = (text: string) => {
    const { arg: _old, ...rest } = value;
    onChange(text ? { ...rest, arg: text } : rest);
  };

  return (
    <FieldLabel label={label} el="div" readOnly={readOnly}>
      <div className="grid gap-2" data-link-field={label}>
        <Select value={kind} onValueChange={(v) => setKind(v as LinkKind)} disabled={readOnly}>
          <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label={t("kindOf", { field: label })}><SelectValue /></SelectTrigger>
          <SelectContent position="popper" className="max-h-80">
            {linkKinds.map((k) => <SelectItem key={k} value={k} className="text-xs">{t(`kinds.${k}`)}</SelectItem>)}
          </SelectContent>
        </Select>
        {action ? (
          <Select value={action} onValueChange={(v) => onChange({ kind: "action", value: v })} disabled={readOnly}>
            <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label={t("action")}><SelectValue /></SelectTrigger>
            <SelectContent position="popper" className="max-h-80">
              {linkActions.map((a) => <SelectItem key={a} value={a} className="text-xs">{t(`actions.${a}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <Input
            id={id}
            className="h-8 text-xs"
            value={value.value}
            readOnly={readOnly}
            inputMode={inputMode[kind]}
            aria-label={t(`targets.${kind as Exclude<LinkKind, "action">}`)}
            placeholder={t(`placeholders.${kind as Exclude<LinkKind, "action">}`)}
            onChange={(e) => onChange({ ...value, value: e.target.value })}
          />
        )}
        {arg && (
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t(`args.${arg}`)}
            {arg === "message" ? (
              <Textarea className="min-h-16 text-xs text-foreground" value={value.arg ?? ""} readOnly={readOnly} onChange={(e) => setArg(e.target.value)} />
            ) : (
              <Input className="h-8 text-xs text-foreground" value={value.arg ?? ""} readOnly={readOnly} onChange={(e) => setArg(e.target.value)} />
            )}
          </label>
        )}
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {!action && kind !== "anchor" && kind !== "phone" && kind !== "email" && (
          <label className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            {t("newTab")}
            <Switch size="sm" checked={Boolean(value.newTab)} disabled={readOnly} onCheckedChange={(newTab) => onChange({ ...value, newTab })} />
          </label>
        )}
      </div>
    </FieldLabel>
  );
}
