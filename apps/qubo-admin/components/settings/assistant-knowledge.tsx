"use client";

import { useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteKnowledgeAction, saveKnowledgeAction, setKnowledgeEnabledAction, syncKnowledgeAction, type KnowledgeResult } from "@/app/assistant-actions";
import { EmptyState } from "@/components/page";
import { Field, Select, TextArea, TextInput } from "@/components/settings/controls";
import { Surface } from "@/components/settings/settings-group";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { formatters } from "@/lib/format";

export type KnowledgeRow = { id: string; locale: string | null; title: string; body: string; source: "manual" | "faq" | "page" | "business"; enabled: boolean };

const PAGE = 25;
const SOURCES = ["manual", "faq", "page", "business"] as const;
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function AssistantKnowledge({ site, entries, locales, readOnly, limits }: { site: string; entries: KnowledgeRow[]; locales: string[]; readOnly: boolean; limits: { title: number; body: number } }) {
  const t = useTranslations("settings.assistant");
  const tCommon = useTranslations("common");
  const { localeName } = formatters(useLocale());
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<KnowledgeRow | "new" | null>(null);
  const [pending, start] = useTransition();

  const found = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return entries.filter((e) => (!source || e.source === source) && (!words.length || words.every((w) => fold(`${e.title} ${e.body}`).includes(w))));
  }, [entries, query, source]);

  const act = (run: () => Promise<KnowledgeResult>, done?: (r: Extract<KnowledgeResult, { ok: true }>) => void) =>
    start(async () => {
      const r = await run();
      if (r.ok) done?.(r);
      else toast.error(r.error);
    });
  const remove = (e: KnowledgeRow) => {
    if (window.confirm(t("deleteConfirm", { title: e.title }))) act(() => deleteKnowledgeAction(site, e.id));
  };

  return (
    <Surface flush>
      <div className="flex flex-wrap items-center gap-2 border-b p-3 sm:px-5">
        <div className="relative min-w-40 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <TextInput type="search" value={query} onChange={(e) => (setQuery(e.target.value), setShown(PAGE))} placeholder={t("searchKnowledge")} aria-label={t("searchKnowledge")} className="pl-8" />
        </div>
        <Select value={source} onChange={(e) => (setSource(e.target.value), setShown(PAGE))} aria-label={t("source")} className="w-auto">
          <option value="">{t("allSources")}</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {t(`sources.${s}`)}
            </option>
          ))}
        </Select>
        {!readOnly && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => act(() => syncKnowledgeAction(site), (r) => r.synced && toast.success(t("synced", { added: r.synced.added, updated: r.synced.updated, removed: r.synced.removed })))}
            >
              <RefreshCw className={pending ? "animate-spin" : undefined} /> {t("sync")}
            </Button>
            <Button type="button" size="sm" onClick={() => setEditing("new")}>
              <Plus /> {t("add")}
            </Button>
          </>
        )}
      </div>
      {entries.length === 0 ? (
        <EmptyState icon={BookOpen} title={t("emptyTitle")} description={t("emptyHelp")} />
      ) : found.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">{t("noMatch")}</p>
      ) : (
        <ul className="divide-y">
          {found.slice(0, shown).map((e) => (
            <li key={e.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
              <div className={e.enabled ? "min-w-0 flex-1" : "min-w-0 flex-1 opacity-55"}>
                <p className="truncate text-sm font-medium">{e.title}</p>
                <p className="mt-0.5 line-clamp-2 break-words text-[13px] text-muted-foreground">{e.body}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(`sources.${e.source}`)}
                  {e.locale && ` · ${localeName(e.locale)}`}
                </p>
              </div>
              {!readOnly && (
                <div className="flex shrink-0 items-center gap-1">
                  {e.source === "manual" && (
                    <Button type="button" variant="ghost" size="icon-sm" disabled={pending} onClick={() => remove(e)} aria-label={`${tCommon("delete")}: ${e.title}`} title={tCommon("delete")}>
                      <Trash2 />
                    </Button>
                  )}
                  <Button type="button" variant="ghost" size="icon-sm" onClick={() => setEditing(e)} aria-label={`${tCommon("edit")}: ${e.title}`} title={tCommon("edit")}>
                    <Pencil />
                  </Button>
                  <Switch checked={e.enabled} disabled={pending} onCheckedChange={(v) => act(() => setKnowledgeEnabledAction(site, e.id, v))} aria-label={t("use", { title: e.title })} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {found.length > shown && (
        <div className="border-t p-2 text-center">
          <Button type="button" variant="ghost" size="sm" onClick={() => setShown((n) => n + PAGE)}>
            {t("more", { count: found.length - shown })}
          </Button>
        </div>
      )}
      {editing && <EntryDialog key={editing === "new" ? "new" : editing.id} site={site} entry={editing === "new" ? null : editing} locales={locales} limits={limits} onClose={() => setEditing(null)} />}
    </Surface>
  );
}

function EntryDialog({ site, entry, locales, limits, onClose }: { site: string; entry: KnowledgeRow | null; locales: string[]; limits: { title: number; body: number }; onClose: () => void }) {
  const t = useTranslations("settings.assistant");
  const tCommon = useTranslations("common");
  const { localeName } = formatters(useLocale());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const synced = entry !== null && entry.source !== "manual";
  const save = (fd: FormData) =>
    start(async () => {
      const r = await saveKnowledgeAction(site, {
        id: entry?.id ?? null,
        locale: synced ? entry.locale : String(fd.get("locale") ?? "") || null,
        title: String(fd.get("title") ?? ""),
        body: String(fd.get("body") ?? ""),
      });
      if (r.ok) onClose();
      else setError(r.error);
    });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(new FormData(e.currentTarget));
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>{entry ? t("editEntry") : t("add")}</DialogTitle>
            <DialogDescription>{synced ? t("editSynced") : t("entryHelp")}</DialogDescription>
          </DialogHeader>
          <Field label={t("entryTitle")} htmlFor="k-title">
            <TextInput id="k-title" name="title" defaultValue={entry?.title} required maxLength={limits.title} autoComplete="off" />
          </Field>
          <Field label={t("entryBody")} htmlFor="k-body">
            <TextArea id="k-body" name="body" defaultValue={entry?.body} required maxLength={limits.body} rows={8} />
          </Field>
          {!synced && locales.length > 1 && (
            <Field label={t("entryLocale")} htmlFor="k-locale" hint={t("entryLocaleHint")}>
              <Select id="k-locale" name="locale" defaultValue={entry?.locale ?? ""}>
                <option value="">{t("anyLocale")}</option>
                {locales.map((l) => (
                  <option key={l} value={l}>
                    {localeName(l)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
