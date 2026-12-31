"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Loader2, MoreHorizontal, Plus, RectangleHorizontal, RectangleVertical, RefreshCw, Settings2, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { createScreenAction, deleteScreenAction, updateScreenAction } from "@/app/screen-actions";
import { Field, RadioCard, Select, TextInput } from "@/components/settings/controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ActionState } from "@/lib/action-state";

export type ScreenPageOption = { documentId: string; title: string };
export type ScreenItem = { id: string; name: string; orientation: "landscape" | "portrait"; documentId: string | null; isDefault: boolean };
type ScreenAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

function useDialogAction(action: ScreenAction, onDone: () => void) {
  const [state, run, pending] = useActionState<ActionState, FormData>(action, null);
  useEffect(() => {
    if (state?.ok) onDone();
    // Only a new answer closes the dialog, not a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return { error: state?.error, run, pending };
}

const Problem = ({ children }: { children?: string }) => (children ? <p role="alert" className="text-sm text-destructive">{children}</p> : null);

function ScreenForm({ site, screen, pages, onDone }: { site: string; screen?: ScreenItem; pages: ScreenPageOption[]; onDone: () => void }) {
  const t = useTranslations("screens.form");
  const ts = useTranslations("screens");
  const tc = useTranslations("common");
  const id = useId();
  const { error, run, pending } = useDialogAction(screen ? updateScreenAction : createScreenAction, onDone);
  // Controlled, so an answer with an error keeps what was filled in.
  const [name, setName] = useState(screen?.name ?? "");
  const [orientation, setOrientation] = useState(screen?.orientation ?? "landscape");
  const [page, setPage] = useState(screen ? (screen.documentId ?? "") : (pages[0]?.documentId ?? "new"));
  return (
    <form action={run} className="space-y-4">
      <input type="hidden" name="site" value={site} />
      {screen && <input type="hidden" name="id" value={screen.id} />}
      <Field label={t("name")} htmlFor={`${id}-name`}>
        <TextInput id={`${id}-name`} name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} maxLength={80} required autoFocus />
      </Field>
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-[13px] font-medium">{t("orientation")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <RadioCard name="orientation" value="landscape" checked={orientation === "landscape"} onChange={() => setOrientation("landscape")} title={ts("landscape")} description={t("landscapeHelp")} icon={<RectangleHorizontal className="size-4" />} />
          <RadioCard name="orientation" value="portrait" checked={orientation === "portrait"} onChange={() => setOrientation("portrait")} title={ts("portrait")} description={t("portraitHelp")} icon={<RectangleVertical className="size-4" />} />
        </div>
      </fieldset>
      <Field label={t("page")} hint={t("pageHint")} htmlFor={`${id}-page`}>
        <Select id={`${id}-page`} name="page" value={page} onChange={(e) => setPage(e.target.value)}>
          {pages.map((p) => <option key={p.documentId} value={p.documentId}>{p.title}</option>)}
          <option value="new">{t("pageNew")}</option>
          <option value="">{t("pageNone")}</option>
        </Select>
      </Field>
      <Problem>{error}</Problem>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="ghost" size="sm">{tc("cancel")}</Button></DialogClose>
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {screen ? (pending ? t("saving") : t("save")) : pending ? t("adding") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** `reason` is the plan message; with it the button is off and says why. */
export function AddScreenButton({ site, pages, reason }: { site: string; pages: ScreenPageOption[]; reason?: string }) {
  const t = useTranslations("screens");
  const [open, setOpen] = useState(false);
  return (
    <>
      <span title={reason}>
        <Button size="sm" disabled={!!reason} onClick={() => setOpen(true)}><Plus /> {t("add")}</Button>
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("form.addTitle")}</DialogTitle>
            <DialogDescription>{t("form.addDescription")}</DialogDescription>
          </DialogHeader>
          <ScreenForm site={site} pages={pages} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Confirm({ site, screen, kind, onDone }: { site: string; screen: ScreenItem; kind: "newAddress" | "delete"; onDone: () => void }) {
  const t = useTranslations(`screens.${kind}`);
  const tc = useTranslations("common");
  const { error, run, pending } = useDialogAction(kind === "delete" ? deleteScreenAction : updateScreenAction, onDone);
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title", { name: screen.name })}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>
      <form action={run} className="space-y-4">
        <input type="hidden" name="site" value={site} />
        <input type="hidden" name="id" value={screen.id} />
        {kind === "newAddress" && <input type="hidden" name="intent" value="address" />}
        <Problem>{error}</Problem>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="ghost" size="sm">{tc("cancel")}</Button></DialogClose>
          <Button type="submit" size="sm" variant={kind === "delete" ? "destructive" : "default"} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />} {t("confirm")}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function ScreenMenu({ site, screen, pages, locked }: { site: string; screen: ScreenItem; pages: ScreenPageOption[]; locked: boolean }) {
  const t = useTranslations("screens");
  const [open, setOpen] = useState<null | "settings" | "newAddress" | "delete">(null);
  const [state, makeDefault, pending] = useActionState<ActionState, FormData>(updateScreenAction, null);
  const close = () => setOpen(null);
  const formId = useId();
  return (
    <>
      <form id={formId} action={makeDefault} hidden>
        <input type="hidden" name="site" value={site} />
        <input type="hidden" name="id" value={screen.id} />
        <input type="hidden" name="intent" value="default" />
      </form>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" disabled={pending} aria-label={t("actions", { name: screen.name })}>
            {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={locked} onSelect={() => setOpen("settings")}><Settings2 /> {t("menu.settings")}</DropdownMenuItem>
          {!screen.isDefault && (
            <DropdownMenuItem disabled={locked} onSelect={() => (document.getElementById(formId) as HTMLFormElement).requestSubmit()}><Star /> {t("menu.makeDefault")}</DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={locked} onSelect={() => setOpen("newAddress")}><RefreshCw /> {t("menu.newAddress")}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setOpen("delete")}><Trash2 /> {t("menu.delete")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {state?.error && <span role="alert" className="sr-only">{state.error}</span>}
      <Dialog open={open !== null} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          {open === "settings" && (
            <>
              <DialogHeader>
                <DialogTitle>{t("form.editTitle", { name: screen.name })}</DialogTitle>
                <DialogDescription>{t("form.editDescription")}</DialogDescription>
              </DialogHeader>
              <ScreenForm site={site} screen={screen} pages={pages} onDone={close} />
            </>
          )}
          {(open === "newAddress" || open === "delete") && <Confirm site={site} screen={screen} kind={open} onDone={close} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
