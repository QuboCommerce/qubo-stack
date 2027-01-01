"use client";

import { AutoField, createUsePuck, useGetPuck, type Field } from "@puckeditor/core";
import { defaultsOf, f, filterPanel, fixedLineTexts, getPath, pageFields, panelOf, panelTabs, registry, setPath, type AnyFieldDef, type FieldMap, type PanelField } from "@qubo/blocks";
import { breakpointNames } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { CircleDot, Search, WrapText, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Children, isValidElement, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCanvasBreakpoint } from "../breakpoint-steps";
import { CanvasTheme } from "../tune-field";
import { PanelTargetProvider, usePanelSite, type PanelTarget } from "./context";
import { PanelRow } from "./panel-row";

type Tab = (typeof panelTabs)[number];

const usePuck = createUsePuck();
const TAB_KEY = "qubo:studio:panel-tab";
const rootTitle: FieldMap = { title: f.text({ label: "Page title" }) };
const rootFields: FieldMap = { ...rootTitle, ...pageFields };
const defaultsCache = new Map<FieldMap, unknown>([rootTitle, rootFields].map((fields) => [fields, defaultsOf(fields)]));

function readTabs(): Record<string, Tab> {
  try {
    return JSON.parse(localStorage.getItem(TAB_KEY) ?? "{}") as Record<string, Tab>;
  } catch {
    return {};
  }
}

/** Keys belong to whatever is being typed in or picked from. */
const TAKES_KEYS = "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=combobox], [role=listbox], [role=menu], [role=dialog], [role=slider]";
const takesKeys = (target: EventTarget | null) => target instanceof Element && target.closest(TAKES_KEYS) !== null;
/** AltGr types `[` and `]` on French and German keyboards and reports Ctrl and Alt as held. */
const hasModifier = (e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; getModifierState: (k: "AltGraph") => boolean }) => (e.ctrlKey || e.metaKey || e.altKey) && !e.getModifierState("AltGraph");

/** The settings panel of the selected block, or of the page. Replaces Puck's field list. */
export function StudioFields({ children }: { children: ReactNode }) {
  const site = usePanelSite();
  const type = usePuck((s) => s.selectedItem?.type ?? null);
  const id = usePuck((s) => (s.selectedItem ? String(s.selectedItem.props.id) : "root"));
  const definition = type ? registry.get(type) : undefined;
  if (type && !definition) return <>{children}</>;
  const fields = definition ? definition.fields : site.isGroup ? rootTitle : rootFields;
  return (
    <FieldsPanel key={id} id={id} type={type ?? "root"} fields={fields} base={definition ? definition.defaults : defaultsCache.get(fields)}>
      {children}
    </FieldsPanel>
  );
}

/** Puck's own field for a path, for the editor of a rich text inside a group or a list. */
function puckField(fields: Record<string, Field> | undefined, path: string): Field | undefined {
  let map = fields;
  let found: Field | undefined;
  for (const part of path.split(".")) {
    if (/^\d+$/.test(part)) continue;
    found = map?.[part];
    map = found?.type === "object" ? (found.objectFields as Record<string, Field>) : found?.type === "array" ? (found.arrayFields as Record<string, Field>) : undefined;
  }
  return found;
}

function FieldsPanel({ id, type, fields, base, children }: { id: string; type: string; fields: FieldMap; base: unknown; children: ReactNode }) {
  const t = useTranslations("studio.panel");
  const tTune = useTranslations("studio.tune");
  const { audience } = usePanelSite();
  const theme = useContext(CanvasTheme) ?? undefined;
  const { breakpoint, show } = useCanvasBreakpoint();
  const getPuck = useGetPuck();
  const props = usePuck((s) => (s.selectedItem?.props ?? s.appState.data.root.props ?? s.appState.data.root) as Record<string, unknown>);
  const readOnly = usePuck((s) => (s.selectedItem ? s.getPermissions({ item: s.selectedItem }) : s.getPermissions({ root: true })).edit === false);
  const puckFields = usePuck((s) => (s.selectedItem ? s.config.components[s.selectedItem.type]?.fields : s.config.root?.fields) as Record<string, Field> | undefined);

  const write = (path: string, value: unknown) => {
    const { dispatch, getItemById, getSelectorForId, appState } = getPuck();
    if (id === "root") {
      const { root } = appState.data;
      if (root.props) dispatch({ type: "replaceRoot", root: { ...root, props: setPath(root.props, path, value) } } as never);
      else dispatch({ type: "setData", data: { root: setPath(root, path, value) } } as never);
      return;
    }
    const item = getItemById(id);
    const at = getSelectorForId(id);
    if (!item || !at) return;
    dispatch({ type: "replace", destinationIndex: at.index, destinationZone: at.zone ?? "root:default-zone", data: { ...item, props: setPath(item.props, path, value) } } as never);
  };

  const richtext = ({ path }: PanelField) => {
    const own = Children.toArray(children).find((c) => isValidElement<{ fieldName?: string }>(c) && c.props.fieldName === path);
    if (own) return own;
    const field = puckField(puckFields, path);
    return field ? <AutoField field={field} value={getPath(props, path) as never} onChange={(v) => write(path, v)} readOnly={readOnly} /> : null;
  };

  const panel = useMemo(() => panelOf(fields, audience), [fields, audience]);
  const tabs = panelTabs.filter((tab) => panel[tab].length > 0);
  const fixedLines = fixedLineTexts(fields, props);
  // Such a text cannot be typed on the page, so its block opens where it can.
  const [stored, setStored] = useState<Tab | undefined>(() => (fixedLines.length ? "content" : readTabs()[type]));
  const tab = stored && tabs.includes(stored) ? stored : (tabs[0] ?? "content");
  const setTab = (next: Tab) => {
    setStored(next);
    localStorage.setItem(TAB_KEY, JSON.stringify({ ...readTabs(), [type]: next }));
  };

  const [query, setQuery] = useState("");
  const [changedOnly, setChangedOnly] = useChangedOnly();
  const search = useRef<HTMLInputElement>(null);
  const filtering = query.trim() !== "" || changedOnly;
  const tuneWords = useMemo(() => [tTune("title"), ...(["x", "y", "scale", "rotate", "origin", "width", "maxWidth", "minWidth", "minHeight", "mt", "mb", "ml", "mr", "order", "z", "opacity", "hide"] as const).map((k) => tTune(`keys.${k}`))], [tTune]);
  const alias = (def: AnyFieldDef) => (def.kind === "tune" ? tuneWords : def.kind === "css" ? [tTune("css.label")] : []);
  const rows = filtering ? filterPanel(panel, { query, changedOnly, audience, props, base, alias }) : [];

  const target: PanelTarget = {
    id,
    props,
    base,
    readOnly,
    write,
    richtext,
    summary: { theme, breakpoint, audience, words: { off: (label) => t("off", { label }), items: (count) => t("items", { count }) } },
  };

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || hasModifier(e) || takesKeys(e.target) || document.querySelector("[role=dialog][data-state=open]")) return;
      if (e.key === "/") {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      } else if (e.key === "[" || e.key === "]") {
        const next = breakpointNames[breakpointNames.indexOf(breakpoint) + (e.key === "]" ? 1 : -1)];
        if (next) show(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [breakpoint, show]);

  const onPanelKey = (e: KeyboardEvent) => {
    if (filtering || hasModifier(e) || takesKeys(e.target)) return;
    // By position too: the digit row of a French keyboard types `&é"'` without Shift.
    const n = /^[1-4]$/.test(e.key) ? Number(e.key) : e.shiftKey ? 0 : Number(/^Digit([1-4])$/.exec(e.code)?.[1] ?? 0);
    const next = tabs[n - 1];
    if (next) {
      e.preventDefault();
      setTab(next);
    }
  };

  const firstGroup = panel.content.find((field) => field.def.kind === "group")?.path;

  return (
    <PanelTargetProvider value={target}>
      <div data-studio-fields={type} tabIndex={-1} onKeyDown={onPanelKey} className="outline-none">
        <div className="sticky top-0 z-10 border-b bg-background">
          <div className="flex items-center gap-1 px-4 pt-2 pb-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={search}
                type="text"
                data-panel-search
                value={query}
                placeholder={t("search")}
                aria-label={t("search")}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                  if (e.key !== "Escape") return;
                  e.stopPropagation();
                  if (query) setQuery("");
                  else e.currentTarget.blur();
                }}
                className="h-8 w-full rounded-md border border-input bg-transparent pr-7 pl-7 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
              {query && (
                <button type="button" aria-label={t("clearSearch")} onClick={() => setQuery("")} className="absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground">
                  <X className="size-3" />
                </button>
              )}
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  data-changed-only
                  aria-pressed={changedOnly}
                  aria-label={t("changedOnly")}
                  onClick={() => setChangedOnly(!changedOnly)}
                  className={cn("flex size-8 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50", changedOnly ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
                >
                  <CircleDot className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("changedOnly")}</TooltipContent>
            </Tooltip>
          </div>
        </div>
        {filtering ? (
          <div data-panel-results className="space-y-2 px-4 py-3">
            {rows.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">{query.trim() ? t("noResults") : t("nothingChanged")}</p>}
            {rows.map((row, i) => {
              const before = rows[i - 1];
              const crumbs = row.crumbs.join(" / ");
              return (
                <div key={row.path} className="space-y-1">
                  {before?.tab !== row.tab && <p className="pt-1 text-[11px] font-medium text-muted-foreground">{t(`tabs.${row.tab}`)}</p>}
                  {crumbs && (before?.tab !== row.tab || before.crumbs.join(" / ") !== crumbs) && <p className="text-[11px] text-muted-foreground">{crumbs}</p>}
                  <PanelRow field={row} open nested={row.def.kind === "group"} />
                </div>
              );
            })}
          </div>
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="gap-0">
            {tabs.length > 1 && (
              <div className="px-4 pt-2">
                <TabsList className="w-full group-data-[orientation=horizontal]/tabs:h-8">
                  {tabs.map((name, i) => (
                    <TabsTrigger key={name} type="button" value={name} aria-keyshortcuts={String(i + 1)} className="px-1 text-xs">{t(`tabs.${name}`)}</TabsTrigger>
                  ))}
                </TabsList>
              </div>
            )}
            <TabsContent value={tab} data-panel-tab={tab} className="space-y-2 px-4 pt-3 [&:not(:has(>[data-panel-group]:last-child))]:pb-3">
              {tab === "content" && fixedLines.length > 0 && (
                <p data-fixed-lines className="flex gap-2 rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground">
                  <WrapText className="mt-px size-3.5 shrink-0" />
                  {t("fixedLines", { count: fixedLines.length, field: fixedLines[0]!.def.meta.label ?? fixedLines[0]!.key })}
                </p>
              )}
              {panel[tab].map((field) => <PanelRow key={field.path} field={field} open={field.path === firstGroup ? true : undefined} />)}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </PanelTargetProvider>
  );
}

// Looking for what a site changed goes from block to block, so the switch outlives the selection.
let changedOnlyNow = false;
function useChangedOnly(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(changedOnlyNow);
  return [
    on,
    (v) => {
      changedOnlyNow = v;
      setOn(v);
    },
  ];
}

/** Label of Puck's rich text field, drawn like the rest of the panel. */
export function StudioFieldLabel({ children, label, el: Tag = "label", className }: { children?: ReactNode; icon?: ReactNode; label: string; el?: "label" | "div"; readOnly?: boolean; className?: string }) {
  return (
    <Tag className={cn("grid gap-1", className)}>
      <span className="text-xs leading-tight text-foreground/80">{label}</span>
      {children}
    </Tag>
  );
}
