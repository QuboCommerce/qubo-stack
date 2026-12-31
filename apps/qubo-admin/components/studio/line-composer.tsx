"use client";

import { createUsePuck, FieldLabel, type Field } from "@puckeditor/core";
import { breakPoints, breaksAt, breaksFor, DocumentFonts, getPath, hashText, registry, ThemeStyles, type BreaksValue, type DocumentData, type FieldAdapters, type LineBreaks } from "@qubo/blocks";
import { breakpointNames, breakpoints, type Breakpoint, type Theme } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { AlertTriangle, Loader2, WrapText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { LocaleText } from "@/app/studio-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BreakpointSteps, useCanvasBreakpoint } from "./breakpoint-steps";
import { LocaleHeader, textPathFor, themeMode, useLocaleTexts } from "./design-fields";
import { ThemeScope } from "./theme/preview";

const usePuck = createUsePuck();
type SiteRef = { slug: string; documentId: string };

const normalize = (v: unknown): BreaksValue => {
  const ranges = (v as Partial<BreaksValue> | null)?.ranges;
  return { ranges: Array.isArray(ranges) ? ranges : [] };
};

export function breaksFieldAdapter(site: SiteRef): NonNullable<FieldAdapters["breaks"]> {
  return (def, ctx) =>
    ({
      type: "custom",
      label: def.meta.label,
      render: ({ value, onChange, readOnly, name }) => (
        <BreaksField label={def.meta.label} help={def.meta.description} of={def.of} name={name} theme={ctx.theme} site={site} value={normalize(value)} onChange={onChange} readOnly={readOnly} />
      ),
    }) satisfies Field;
}

function BreaksField({
  label,
  help,
  of,
  name,
  theme,
  site,
  value,
  onChange,
  readOnly,
}: {
  label: string;
  help?: string;
  of: string;
  name: string;
  theme: Theme | undefined;
  site: SiteRef;
  value: BreaksValue;
  onChange: (v: BreaksValue) => void;
  readOnly?: boolean;
}) {
  const t = useTranslations("studio.lineComposer");
  const [open, setOpen] = useState(false);
  const path = textPathFor(name, of);
  const nodeId = usePuck((s) => (s.selectedItem?.props as { id?: string } | undefined)?.id ?? "");
  const text = usePuck((s) => {
    const v = s.selectedItem ? getPath(s.selectedItem.props, path) : undefined;
    return typeof v === "string" ? v : "";
  });
  const at = breaksFor(text, value);
  const own = at ? breakpointNames.filter((bp) => at[bp]) : [];
  // Breaks of another wording: a translation's, or left over from before this text was edited.
  const unknown = value.ranges.length > 0 && !at;
  const fullPath = nodeId ? `${nodeId}.${path}` : "";
  const { locales } = useLocaleTexts(site, fullPath, text, unknown && !!fullPath);
  const known = new Set((locales ?? []).flatMap((l) => (l.text ? [hashText(l.text)] : [])));
  const reset = unknown && !!locales && value.ranges.some((r) => !known.has(r.hash));

  return (
    <FieldLabel label={label} el="div" readOnly={readOnly}>
      <div className="space-y-2" data-breaks-field>
        <button
          type="button"
          disabled={readOnly || !text || !theme}
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-2 rounded-md border border-dashed px-2.5 py-2 text-left text-xs hover:bg-muted/50 disabled:opacity-50"
        >
          <WrapText className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">
            {own.length ? t("composedAt", { list: own.map((bp) => (bp === "base" ? t("all") : bp)).join(", ") }) : <span className="text-muted-foreground">{t("compose")}</span>}
          </span>
        </button>
        {reset && (
          <p role="status" className="flex items-start gap-1.5 text-xs text-amber-600">
            <AlertTriangle className="mt-0.5 size-3 shrink-0" />
            <span>
              {t("reset")}{" "}
              <button type="button" disabled={readOnly} className="font-medium underline underline-offset-2" onClick={() => setOpen(true)}>{t("reopen")}</button>
            </span>
          </p>
        )}
        {help && <p className="text-xs text-muted-foreground">{help}</p>}
      </div>
      {open && theme && (
        <ComposerDialog
          theme={theme}
          site={site}
          nodeId={nodeId}
          path={fullPath}
          primaryText={text}
          value={value}
          onClose={() => setOpen(false)}
          onSave={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </FieldLabel>
  );
}

function ComposerDialog({
  theme,
  site,
  nodeId,
  path,
  primaryText,
  value,
  onClose,
  onSave,
}: {
  theme: Theme;
  site: SiteRef;
  nodeId: string;
  path: string;
  primaryText: string;
  value: BreaksValue;
  onClose: () => void;
  onSave: (v: BreaksValue) => void;
}) {
  const t = useTranslations("studio.lineComposer");
  const { locales, error } = useLocaleTexts(site, path, primaryText);
  const data = usePuck((s) => s.appState.data);
  const [draft, setDraft] = useState(value);
  const { breakpoint } = useCanvasBreakpoint();
  const box = useCanvasText(nodeId, primaryText);

  const setFor = (text: string, at: LineBreaks) => {
    const hash = hashText(text);
    const rest = draft.ranges.filter((r) => r.hash !== hash);
    setDraft({ ranges: Object.values(at).some(Boolean) ? [...rest, { hash, at }] : rest });
  };
  const save = () => {
    // Breaks for wording no language uses any more can never apply again.
    const known = new Set((locales ?? []).flatMap((l) => (l.text ? [hashText(l.text)] : [])));
    onSave(locales && !error ? { ranges: draft.ranges.filter((r) => known.has(r.hash)) } : draft);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl" data-line-composer>
        <ThemeStyles theme={theme} />
        <DocumentFonts theme={theme} data={[data as DocumentData]} registry={registry} />
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="-mx-1 max-h-[60dvh] space-y-3 overflow-y-auto px-1">
          {!locales ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> {t("loading")}</div>
          ) : (
            locales.map((l) => <ComposerRow key={l.locale} theme={theme} entry={l} box={box} at={breaksFor(l.text ?? "", draft)} onChange={(at) => setFor(l.text ?? "", at)} />)
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">{box ? t("shownAt", { width: Math.round(box.width), name: breakpoint === "base" ? t("all") : breakpoint }) : null}</span>
          <span className="flex gap-2">
            <Button variant="outline" onClick={onClose}>{t("cancel")}</Button>
            <Button onClick={save}>{t("save")}</Button>
          </span>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ComposerRow({ theme, entry, box, at, onChange }: { theme: Theme; entry: LocaleText; box: TextBox | null; at: LineBreaks | undefined; onChange: (at: LineBreaks) => void }) {
  const t = useTranslations("studio.lineComposer");
  const { breakpoint } = useCanvasBreakpoint();
  const text = entry.text ?? "";
  const active = breaksAt(at, breakpoint);
  const smaller = breakpointNames[breakpointNames.indexOf(breakpoint) - 1];
  const own = at?.[breakpoint];
  const set = (offsets: number[] | undefined) => {
    const { [breakpoint]: _old, ...rest } = at ?? {};
    onChange(offsets ? { ...rest, [breakpoint]: offsets } : rest);
  };
  const toggle = (offset: number) => set(active.includes(offset) ? active.filter((o) => o !== offset) : [...active, offset].sort((a, b) => a - b));
  // At the smallest width there is nothing to switch off, so no list says the same as an empty one.
  const clear = () => set(smaller ? [] : undefined);

  return (
    <section className="rounded-lg border p-3" data-composer-row={entry.locale}>
      <LocaleHeader entry={entry} />
      {entry.text === null ? (
        <p className="text-xs text-muted-foreground">{t("notTranslated")}</p>
      ) : (
        <>
          <ThemeScope theme={theme} mode={themeMode(theme)} className="overflow-hidden rounded-md px-3 py-3" style={{ background: "var(--qb-background)", color: "var(--qb-heading)" }}>
            {box ? (
              <Fitted width={box.width}>
                <p data-composer-text style={{ ...box.style, margin: 0, textWrap: active.length ? "wrap" : box.wrap }}>
                  <Gaps text={text} active={active} onToggle={toggle} />
                </p>
              </Fitted>
            ) : (
              <p className="qb-font-heading" style={{ margin: 0, fontSize: 22 }}><Gaps text={text} active={active} onToggle={toggle} /></p>
            )}
          </ThemeScope>
          <div className="flex flex-wrap items-center gap-x-3">
            <BreakpointSteps label={t("title")} value={{ ...at, base: at?.base ?? [] }} onChange={(v) => onChange(at?.base ? v : omitBase(v))} />
            <span className="mt-1.5 text-[11px] text-muted-foreground">
              {own ? (own.length ? t("ownBreaks", { count: own.length }) : t("noBreaks")) : active.length ? t("follows", { name: ownerOf(at, breakpoint, t("all")) }) : t("natural")}
            </span>
            <span className="mt-1.5 ml-auto flex gap-1">
              {smaller && (
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => set([...breaksAt(at, smaller)])}>{t("copySmaller")}</Button>
              )}
              <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" disabled={!active.length} onClick={clear}>{t("clear")}</Button>
            </span>
          </div>
        </>
      )}
    </section>
  );
}

const omitBase = ({ base: _base, ...rest }: LineBreaks): LineBreaks => rest;

/** The smaller breakpoint whose breaks are in effect. */
function ownerOf(at: LineBreaks | undefined, bp: Breakpoint, all: string): string {
  const owner = breakpointNames.slice(0, breakpointNames.indexOf(bp) + 1).filter((b) => at?.[b]).at(-1) ?? "base";
  return owner === "base" ? all : `${owner} (${breakpoints[owner]} px)`;
}

/**
 * The text with every gap clickable. A gap is the space itself, inline and
 * unpadded, so the lines wrap exactly where they do on the page.
 */
function Gaps({ text, active, onToggle }: { text: string; active: number[]; onToggle: (offset: number) => void }) {
  const t = useTranslations("studio.lineComposer");
  const out: ReactNode[] = [];
  let cursor = 0;
  for (const offset of breakPoints(text)) {
    const end = offset + /^\s+/.exec(text.slice(offset))![0].length;
    const on = active.includes(offset);
    const word = text.slice(cursor, offset);
    out.push(
      <span key={`w${offset}`}>{word}</span>,
      <span
        key={`g${offset}`}
        role="button"
        tabIndex={0}
        aria-pressed={on}
        aria-label={t("breakAfter", { word })}
        title={t("breakAfter", { word })}
        onClick={() => onToggle(offset)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onToggle(offset);
        }}
        className={cn(
          "relative cursor-pointer outline-none after:absolute after:-inset-x-[0.15em] after:top-[0.1em] after:h-[1em] after:min-w-[0.3em] after:rounded-sm after:transition-colors",
          on ? "after:bg-primary/70" : "after:bg-primary/15 hover:after:bg-primary/50",
          "focus-visible:after:ring-2 focus-visible:after:ring-ring",
        )}
      >
        {" "}
      </span>,
    );
    if (on) out.push(<br key={`b${offset}`} />);
    cursor = end;
  }
  out.push(<span key="last">{text.slice(cursor)}</span>);
  return <>{out}</>;
}

/** Lays children out at the page's real width and scales the result down to what fits. */
function Fitted({ width, children }: { width: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 1, height: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const scale = Math.min(1, outer.current.clientWidth / width);
      const height = inner.current.offsetHeight * scale;
      setSize((s) => (s.scale === scale && s.height === height ? s : { scale, height }));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(outer.current!);
    seen.observe(inner.current!);
    return () => seen.disconnect();
  }, [width]);
  return (
    <div ref={outer} style={{ height: size.height || undefined, overflow: "hidden" }}>
      <div ref={inner} style={{ width, transform: `scale(${size.scale})`, transformOrigin: "0 0" }}>{children}</div>
    </div>
  );
}

// ------------------------------------------------- measuring the canvas ---

type TextBox = { width: number; wrap: "balance" | "wrap"; style: CSSProperties };
const letters = (s: string | null) => (s ?? "").replace(/\s+/g, "");

function findText(nodeId: string, text: string): HTMLElement | null {
  const frame = document.querySelector<HTMLIFrameElement>(".studio-canvas iframe")?.contentDocument;
  const root = frame?.querySelector<HTMLElement>(`[data-puck-component="${CSS.escape(nodeId)}"]`);
  if (!root) return null;
  const candidates = [root, ...root.querySelectorAll<HTMLElement>(".qb-heading, .qb-eyebrow")].filter((el) => el.matches(".qb-heading, .qb-eyebrow"));
  return candidates.find((el) => letters(el.textContent) === letters(text)) ?? null;
}

function measureText(el: HTMLElement): TextBox {
  const css = el.ownerDocument.defaultView!.getComputedStyle(el);
  // A box that hugs its text would measure the current lines, not the room there is for them.
  const before = el.style.getPropertyValue("inline-size");
  el.style.setProperty("inline-size", "100%");
  const width = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  if (before) el.style.setProperty("inline-size", before);
  else el.style.removeProperty("inline-size");
  const { fontFamily, fontSize, fontWeight, fontStyle, letterSpacing, lineHeight, textTransform, textAlign, textShadow } = css;
  const style = { fontFamily, fontSize, fontWeight, fontStyle, letterSpacing, lineHeight, textTransform, textAlign, textShadow } as CSSProperties;
  return { width, style, wrap: el.style.textWrap === "wrap" || !el.classList.contains("qb-heading") ? "wrap" : "balance" };
}

/** Width and font of the text as the canvas shows it, measured again whenever the canvas changes size. */
function useCanvasText(nodeId: string, text: string): TextBox | null {
  const [box, setBox] = useState<TextBox | null>(null);
  useEffect(() => {
    const el = findText(nodeId, text);
    if (!el) return setBox(null);
    const measure = () => {
      const next = measureText(el);
      setBox((b) => (JSON.stringify(b) === JSON.stringify(next) ? b : next));
    };
    measure();
    const view = el.ownerDocument.defaultView!;
    view.addEventListener("resize", measure);
    void el.ownerDocument.fonts.ready.then(measure);
    return () => view.removeEventListener("resize", measure);
  }, [nodeId, text]);
  return box;
}
