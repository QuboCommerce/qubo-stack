"use client";

import { RichTextMenu, type RichtextField } from "@puckeditor/core";
import { cn } from "@qubo/shared/utils";
import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { usePanelSite } from "./panel/context";

type MenuProps = Parameters<NonNullable<RichtextField["renderMenu"]>>[0];
type Editor = NonNullable<MenuProps["editor"]>;

/** Puck's editor type does not know the link extension it loads. */
type LinkChain = {
  setTextSelection: (at: { from: number; to: number }) => LinkChain;
  extendMarkRange: (mark: "link") => LinkChain;
  setLink: (attributes: { href: string; target: string | null; rel: string | null }) => LinkChain;
  insertContent: (content: unknown) => LinkChain;
  unsetLink: () => LinkChain;
  run: () => boolean;
};

const PAGE = "page:";
const isExternal = (href: string) => /^(https?:)?\/\//i.test(href);

/** What was typed, as an address: a bare domain or e-mail gets its scheme. */
export function normalizeHref(text: string): string {
  const v = text.trim();
  if (!v || /^([a-z][a-z\d+.-]*:|\/|#|\?)/i.test(v)) return v;
  if (/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(v)) return `mailto:${v}`;
  if (/^\+?[\d\s().-]{6,}$/.test(v)) return `tel:${v.replace(/[^\d+]/g, "")}`;
  return `https://${v}`;
}

/** The rich text toolbar of the panel: Puck's buttons, then the link. */
export function RichTextLinkMenu({ children, editor, readOnly }: MenuProps) {
  return (
    <RichTextMenu>
      {children}
      {editor && (
        <RichTextMenu.Group>
          <LinkControl editor={editor} active={editor.isActive("link")} disabled={readOnly} />
        </RichTextMenu.Group>
      )}
    </RichTextMenu>
  );
}

function LinkControl({ editor, active, disabled }: { editor: Editor; active: boolean; disabled?: boolean }) {
  const t = useTranslations("studio.textLink");
  const { pages } = usePanelSite();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"page" | "url">("page");
  const [page, setPage] = useState("");
  const [url, setUrl] = useState("");
  const [newTab, setNewTab] = useState(false);
  const selection = useRef({ from: 0, to: 0 });

  const onOpenChange = (next: boolean) => {
    if (next) {
      const { from, to } = editor.state.selection;
      selection.current = { from, to };
      const mark = editor.getAttributes("link") as { href?: string; target?: string | null };
      const href = mark.href ?? "";
      const known = href.startsWith(PAGE) && pages.some((p) => p.slug === href.slice(PAGE.length));
      setKind(known || !href ? "page" : "url");
      setPage(known ? href.slice(PAGE.length) : "");
      setUrl(known ? "" : href);
      setNewTab(mark.target === "_blank");
    }
    setOpen(next);
  };

  /** Puck only saves edits made while the editor has the focus, so it gets it back first. */
  const chain = () => {
    editor.view.focus();
    return (editor.chain() as unknown as LinkChain).setTextSelection(selection.current);
  };
  const href = kind === "page" ? (page ? `${PAGE}${page}` : "") : normalizeHref(url);
  const apply = () => {
    if (!href) return;
    const attributes = { href, target: newTab ? "_blank" : null, rel: newTab || isExternal(href) ? "noopener" : null };
    const { from, to } = selection.current;
    // Nothing selected and not on a link: the page's name, or the address, becomes the text.
    if (from === to && !active) {
      const text = kind === "page" ? (pages.find((p) => p.slug === page)?.label ?? page) : url.trim();
      chain().insertContent({ type: "text", text, marks: [{ type: "link", attrs: attributes }] }).run();
    } else chain().extendMarkRange("link").setLink(attributes).run();
    setOpen(false);
  };
  const remove = () => {
    chain().extendMarkRange("link").unsetLink().run();
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-text-link
          disabled={disabled}
          aria-label={active ? t("edit") : t("add")}
          title={active ? t("edit") : t("add")}
          // Keeps the text selected and the editor focused.
          onMouseDown={(e) => e.preventDefault()}
          className={cn("flex size-6 items-center justify-center rounded outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40", active ? "bg-primary/10 text-primary" : "text-foreground/70")}
        >
          <Link2 className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 p-3" onCloseAutoFocus={(e) => e.preventDefault()} onKeyDown={(e) => e.stopPropagation()}>
        <div role="group" aria-label={t("target")} className="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
          {(["page", "url"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn("h-7 rounded text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50", kind === k ? "bg-background shadow-sm" : "text-muted-foreground")}>
              {t(k)}
            </button>
          ))}
        </div>
        {kind === "page" ? (
          <Command className="rounded-md border" defaultValue={page ? pages.find((p) => p.slug === page)?.label : undefined}>
            <CommandInput placeholder={t("searchPages")} />
            <CommandList className="max-h-44">
              <CommandEmpty>{t("noPages")}</CommandEmpty>
              {pages.map((p) => (
                <CommandItem key={p.slug} value={`${p.label} ${p.path}`} data-checked={p.slug === page || undefined} onSelect={() => setPage(p.slug)} className={cn("gap-2 text-xs", p.slug === page && "font-medium text-primary")}>
                  <span className="truncate">{p.label}</span>
                  <span className="ml-auto truncate text-muted-foreground">{p.path}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        ) : (
          <Input
            autoFocus
            className="h-8 text-xs md:text-xs"
            value={url}
            inputMode="url"
            placeholder="https://"
            aria-label={t("url")}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              apply();
            }}
          />
        )}
        <label className="flex items-center justify-between gap-2 text-xs">
          {t("newTab")}
          <Switch size="sm" checked={newTab} onCheckedChange={setNewTab} />
        </label>
        <div className="flex gap-2">
          {active && <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={remove}>{t("remove")}</Button>}
          <Button type="button" size="sm" className="ml-auto h-7 text-xs" disabled={!href} onClick={apply}>{t("apply")}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
