"use client";

import "@puckeditor/core/puck.css";
import "./studio.css";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Puck, createUsePuck, useGetPuck, type Config, type Data } from "@puckeditor/core";
import { instantiate, pageOverlay, pageSettings, registry, type Capability, type DocumentData, type SiteType } from "@qubo/blocks";
import { previewTransition, revealMenu, revealTab, startCanvasRuntime } from "@qubo/blocks/runtime";
import { createEditorConfig } from "@qubo/blocks/editor";
import { breakpointNames, breakpoints, type Breakpoint, type Theme } from "@qubo/stylekit";
import type { ViewIndex } from "@qubo/studio";
import {
  AlertTriangle,
  Blocks,
  Check,
  Clapperboard,
  Eye,
  CloudOff,
  History,
  Layers,
  Loader2,
  Monitor,
  Moon,
  Paintbrush,
  MoreHorizontal,
  PanelLeft,
  Plus,
  RectangleVertical,
  Redo2,
  Rocket,
  SlidersHorizontal,
  Sun,
  Trash2,
  Tv,
  Undo2,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@qubo/shared/utils";
import type { SectionEntry } from "@/lib/section-catalog";
import { AddSectionDialog } from "./add-section-dialog";
import { CanvasBreakpoint } from "./breakpoint-steps";
import { decorFieldAdapter, durationFieldAdapter, easingFieldAdapter, presetFieldAdapter, responsiveFieldAdapter } from "./design-fields";
import { linkFieldAdapter } from "./link-field";
import { mediaFieldAdapter } from "./media-field";
import { breaksFieldAdapter } from "./line-composer";
import { CanvasFonts, CanvasNodeStyles, CanvasTheme, cssFieldAdapter, OutlineTunedBadges, TunedActionBar, tuneFieldAdapter } from "./tune-field";
import { discardDraftAction, loadDraftAction, publishAction } from "@/app/studio-actions";
import { loadThemeAction, publishThemeAction } from "@/app/theme-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { relativeTime } from "@/lib/format";
import { studioHref } from "@/lib/view-meta";
import { HistorySheet } from "./history-sheet";
import { useReportPresence } from "@qubo/realtime/client";
import { BlockPresenceOverlay, DocumentPresence } from "@/components/presence";
import { useDocumentSync, type DocumentSync } from "./use-document-sync";
import { useLiveCanvas, useStudioLease, type StudioLease } from "./use-studio-lease";
import { peerColor } from "@/components/presence";
import { TvStage } from "./tv-stage";
import { ViewPicker } from "./view-picker";
import { ThemePanel } from "./theme/theme-panel";
import { CanvasScrollbar } from "./canvas-scrollbar";
import { useThemeEditor, type ThemeEditor, type ThemeRecord } from "./theme/use-theme-editor";

type ViewEntry = ViewIndex["groups"][number]["entries"][number];

export type StudioEditorProps = {
  site: { id: string; slug: string; name: string; type: SiteType; capabilities: Capability[] };
  index: ViewIndex;
  view: ViewEntry;
  document: { id: string; data: DocumentData; version: number; hasUnpublishedChanges: boolean };
  theme: Theme | null;
  /** The active theme's editable draft (null when the site has no theme). */
  themeRecord: ThemeRecord | null;
  audience: "merchant" | "builder";
  canPublish: boolean;
  /** Site outside the plan: the canvas behaves as a follower, nothing can be changed. */
  readOnly?: boolean;
  locale: string;
};

const usePuck = createUsePuck();
const readOnlyPermissions = { drag: false, duplicate: false, delete: false, edit: false, insert: false };
const editPermissions = { drag: true, duplicate: true, delete: true, edit: true, insert: true };
const ROOT_ZONE = "root:default-zone";
// Puck rebuilds every slot on the canvas when `plugins` changes identity, which drops the focus of
// inline text. It also makes a new list itself when `plugins` is unset and another prop changes.
const puckFrame = { enabled: true };
const puckPlugins: never[] = [];

// ------------------------------------------------------------ breakpoints ---

function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => true,
  );
}

type Viewport = "fit" | Breakpoint | "tv" | "tvPortrait";
/** Each breakpoint is previewed where it starts; base has no start, so it gets a phone's width. */
const viewports: { id: Viewport; width: number | null }[] = [
  { id: "fit", width: null },
  ...breakpointNames.map((id) => ({ id, width: breakpoints[id] || 375 })),
];
/** Offered for pages of the kind "screen": a TV has one size, and the canvas is scaled to fit. */
const tvSizes = { tv: { width: 1920, height: 1080 }, tvPortrait: { width: 1080, height: 1920 } };
const screenViewports: typeof viewports = [{ id: "tv", width: null }, { id: "tvPortrait", width: null }, ...viewports];
const tvSizeOf = (v: Viewport) => (v === "tv" || v === "tvPortrait" ? tvSizes[v] : null);

// ----------------------------------------------------------------- canvas ---

/** Runs the site runtime (effects, menus, ambient video) inside the canvas iframe. */
function CanvasRuntime({ document: frameDoc, onDocument, children }: { document?: Document; onDocument: (d: Document | null) => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!frameDoc) return;
    onDocument(frameDoc);
    const stop = startCanvasRuntime(frameDoc);
    return () => {
      stop();
      onDocument(null);
    };
  }, [frameDoc, onDocument]);
  return <>{children}</>;
}

// ----------------------------------------------------------------- editor ---

export function StudioEditor(props: StudioEditorProps) {
  const { site, document: doc, audience } = props;
  const [editor, setEditor] = useState({ key: 0, data: doc.data });
  const [mode, setMode] = useState<"light" | "dark">("light");
  const themeEditor = useThemeEditor(site.slug, props.themeRecord);
  // The canvas previews the theme draft live; deferring keeps sliders responsive.
  const theme = useDeferredValue(themeEditor.theme ?? props.theme);
  // Field options (scheme, button and preset pickers) only change when those lists do.
  const fieldThemeKey = theme
    ? JSON.stringify([theme.schemes.map((s) => [s.id, s.name]), theme.buttons.map((b) => [b.id, b.name]), theme.defaultScheme, theme.defaultButton, [theme.decor, theme.surfaces.gradients, theme.surfaces.presets, theme.effects.presets, theme.motion.transitions, theme.shape.textShadows].map((l) => l.map((x) => [x.id, x.name]))])
    : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fieldTheme = useMemo(() => theme, [fieldThemeKey]);
  const sync = useDocumentSync({
    site: site.slug,
    documentId: doc.id,
    version: doc.version,
    hasUnpublishedChanges: doc.hasUnpublishedChanges,
    initialData: doc.data,
  });

  const config = useMemo(
    () =>
      createEditorConfig(registry, {
        capabilities: site.capabilities,
        fieldContext: { theme: fieldTheme ?? undefined, audience },
        page: !props.view.key.startsWith("group:"),
        adapters: {
          media: mediaFieldAdapter({ slug: site.slug, id: site.id }),
          duration: durationFieldAdapter,
          easing: easingFieldAdapter,
          link: linkFieldAdapter,
          preset: presetFieldAdapter,
          responsive: responsiveFieldAdapter,
          tune: tuneFieldAdapter,
          css: cssFieldAdapter,
          decor: decorFieldAdapter({ slug: site.slug, documentId: doc.id }),
          breaks: breaksFieldAdapter({ slug: site.slug, documentId: doc.id }),
        },
      }) as Config,
    [site.capabilities, site.slug, site.id, doc.id, fieldTheme, audience, props.view.key],
  );

  // "Fit" follows the window, so it edits the value for every width rather than
  // an override for whatever width this screen happens to have. A TV has no other widths either.
  const [viewport, setViewport] = useState<Viewport>(props.view.pageKind === "screen" ? "tv" : "fit");
  const canvasBreakpoint = useMemo(() => ({ breakpoint: viewport === "fit" || viewport === "tv" || viewport === "tvPortrait" ? ("base" as const) : viewport, show: setViewport }), [viewport]);

  const [canvasDoc, setCanvasDoc] = useState<Document | null>(null);
  const overrides = useMemo(
    () => ({
      iframe: ({ children, document: d }: { children: React.ReactNode; document?: Document }) => (
        <CanvasRuntime document={d} onDocument={setCanvasDoc}>
          {children}
          <CanvasNodeStyles />
          <CanvasFonts />
        </CanvasRuntime>
      ),
      actionBar: TunedActionBar,
    }),
    [],
  );

  const metadata = useMemo(
    () => ({
      theme: theme ?? undefined,
      mode,
      locale: props.locale,
      site: { id: site.id, type: site.type, capabilities: site.capabilities, name: site.name },
      data: {},
    }),
    [theme, mode, props.locale, site],
  );

  // One editing tab per document; everyone else follows live (read-only).
  const lease = useStudioLease({ siteId: site.id, documentId: doc.id, onLost: () => void sync.flush() });
  const following = lease.role === "follower" || !!props.readOnly;
  const followingRef = useRef(following);
  followingRef.current = following;
  const pushRef = useRef<(data: unknown) => void>(() => {});
  const { markActive } = lease;
  const onChange = useCallback(
    (data: unknown) => {
      if (followingRef.current) return;
      sync.onChange(data);
      pushRef.current(data);
      markActive();
    },
    [sync, markActive],
  );

  const replace = useCallback(
    (next: { data: unknown; version: number; hasUnpublishedChanges: boolean }) => {
      sync.reset(next.data, next.version, next.hasUnpublishedChanges);
      // Remount: the editor starts a fresh undo history on the new content.
      setEditor((e) => ({ key: e.key + 1, data: next.data as DocumentData }));
    },
    [sync],
  );

  return (
    <TooltipProvider delayDuration={300}>
      <CanvasTheme value={theme ?? null}>
        <Puck
          key={editor.key}
          config={config}
          data={editor.data as Partial<Data>}
          onChange={onChange}
          metadata={metadata}
          iframe={puckFrame}
          plugins={puckPlugins}
          overrides={overrides}
          permissions={following ? readOnlyPermissions : editPermissions}
        >
          <CanvasBreakpoint value={canvasBreakpoint}>
            <StudioLayout {...props} viewport={viewport} setViewport={setViewport} canvasDoc={canvasDoc} theme={theme} themeEditor={themeEditor} sync={sync} mode={mode} setMode={setMode} replace={replace} lease={lease} pushRef={pushRef} />
          </CanvasBreakpoint>
        </Puck>
      </CanvasTheme>
    </TooltipProvider>
  );
}

// ----------------------------------------------------------------- layout ---

function StudioLayout({
  site,
  index,
  view,
  document: doc,
  theme,
  canPublish,
  audience,
  themeEditor,
  sync,
  mode,
  setMode,
  replace,
  lease,
  pushRef,
  canvasDoc,
  viewport,
  setViewport,
}: StudioEditorProps & {
  viewport: Viewport;
  setViewport: (v: Viewport) => void;
  canvasDoc: Document | null;
  themeEditor: ThemeEditor;
  sync: DocumentSync;
  mode: "light" | "dark";
  setMode: (m: "light" | "dark") => void;
  replace: (next: { data: unknown; version: number; hasUnpublishedChanges: boolean }) => void;
  lease: StudioLease;
  pushRef: React.RefObject<(data: unknown) => void>;
}) {
  const t = useTranslations("studio.editor");
  const locale = useLocale();
  const router = useRouter();
  const wide = useMedia("(min-width: 1024px)");
  const tabletUp = useMedia("(min-width: 768px)");
  const params = useSearchParams();
  const [leftTab, setLeftTab] = useState<"sections" | "add" | "theme">(params.get("panel") === "theme" && themeEditor.draft ? "theme" : "sections");
  const [leftOpen, setLeftOpen] = useState(params.get("panel") === "theme");
  const [sheet, setSheet] = useState<null | "sections" | "add" | "fields" | "theme">(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [addAt, setAddAt] = useState<{ index: number; after: string | null } | null>(null);
  const getPuck = useGetPuck();

  const history = usePuck((s) => s.history);
  const selected = usePuck((s) => s.selectedItem);
  useReportPresence({ documentId: doc.id, blockId: selected ? String(selected.props.id) : undefined });
  const selectedId = selected ? String(selected.props.id) : null;
  useEffect(() => {
    if (!canvasDoc || !selectedId) return;
    revealMenu(canvasDoc, selectedId);
    revealTab(canvasDoc, selectedId);
  }, [canvasDoc, selectedId]);
  const componentLabel = usePuck((s) => (s.selectedItem ? s.config.components[s.selectedItem.type]?.label ?? s.selectedItem.type : null));

  // ------------------------------------------------ lease + live canvas ---
  const following = lease.role === "follower";
  const received = useRef(false);
  const live = useLiveCanvas({
    siteId: site.id,
    documentId: doc.id,
    role: lease.role,
    clientId: lease.clientId,
    onRemote: (data) => {
      received.current = true;
      getPuck().dispatch({ type: "setData", data: data as Data });
    },
  });
  pushRef.current = live.push;

  const prevRole = useRef(lease.role);
  useEffect(() => {
    const was = prevRole.current;
    prevRole.current = lease.role;
    if (lease.role !== "editor" || was === "editor") return;
    if (was !== "follower") return live.start(getPuck().appState.data);
    // Took over from someone: rebase autosave on the latest saved draft. The
    // live canvas we followed may be ahead of it (their last edits); keep it.
    void (async () => {
      const res = await loadDraftAction(site.slug, doc.id);
      if (!res.ok) return void toast.error(res.error);
      if (!received.current) {
        replace(res);
        live.start(res.data);
        return;
      }
      const current = getPuck().appState.data;
      sync.reset(res.data, res.version, res.hasUnpublishedChanges);
      sync.onChange(current);
      live.start(current);
    })();
  }, [lease.role, live, getPuck, site.slug, doc.id, replace, sync]);

  // Requests for control (holder side).
  const shownRequests = useRef(new Set<string>());
  useEffect(() => {
    const ids = new Set(lease.requests.map((r) => `lease-${r.clientId}`));
    for (const id of shownRequests.current) if (!ids.has(id)) toast.dismiss(id);
    shownRequests.current = ids;
    for (const r of lease.requests) {
      toast(t("leaseRequest", { name: r.name, view: view.label }), {
        id: `lease-${r.clientId}`,
        duration: 60_000,
        action: {
          label: t("giveControl"),
          onClick: async () => {
            await sync.flush();
            await lease.grant(r);
            toast.success(t("nowEditing", { name: r.name }), { duration: 2000 });
          },
        },
        cancel: { label: t("keepControl"), onClick: () => lease.dismiss(r) },
        onDismiss: () => lease.dismiss(r),
      });
    }
  }, [lease, sync, view.label, t]);

  const dual = theme?.modeStrategy === "dual";
  const exitHref = `/${site.slug}/online-store`;

  const themeSync = themeEditor.sync;
  // While the Theme panel is open, undo/redo and the save status follow the theme.
  const themeActive = !!themeEditor.draft && (tabletUp ? leftTab === "theme" && (wide || leftOpen) : sheet === "theme");
  const undo = themeActive
    ? { can: themeEditor.canUndo, run: themeEditor.undo, label: t("undoTheme") }
    : { can: history.hasPast && !following, run: () => history.back(), label: t("undo") };
  const redo = themeActive
    ? { can: themeEditor.canRedo, run: themeEditor.redo, label: t("redoTheme") }
    : { can: history.hasFuture && !following, run: () => history.forward(), label: t("redo") };
  const themeDirty = !!themeEditor.draft && themeSync.hasUnpublishedChanges;

  const [scrollDrag, setScrollDrag] = useState(false);

  // The overlay this page leaves through (its own pick or the theme's), played over the canvas.
  const rootProps = usePuck((s) => s.appState.data.root?.props);
  const pageTransition = useMemo(() => (theme ? pageOverlay(theme, pageSettings(rootProps)) : null), [theme, rootProps]);
  const [playing, setPlaying] = useState(false);
  const playTransition = useCallback(async () => {
    if (!canvasDoc || !pageTransition || !theme || playing) return;
    const host = canvasDoc.querySelector<HTMLElement>("[data-theme]") ?? canvasDoc.body;
    setPlaying(true);
    try {
      await previewTransition(host, pageTransition, { theme, hold: 400, reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    } finally {
      setPlaying(false);
    }
  }, [canvasDoc, pageTransition, theme, playing]);
  const docDirty = sync.hasUnpublishedChanges;

  // One Publish for what you see: the page and, when edited, the theme.
  const publish = useCallback(async () => {
    if (!canPublish) return;
    setPublishing(true);
    try {
      if (!(await sync.flush()) || (themeDirty && !(await themeSync.flush()))) {
        toast.error(t("resolveSave"));
        return;
      }
      if (themeDirty && themeEditor.issues.length) {
        toast.error(t("themeInvalid"));
        return;
      }
      const done: string[] = [];
      if (themeDirty) {
        const res = await publishThemeAction(site.slug, { themeId: themeEditor.id });
        if (!res.ok) return void toast.error(res.error);
        themeSync.markPublished();
        done.push(t("publishedTheme", { version: res.version }));
      }
      if (docDirty) {
        const res = await publishAction(site.slug, { documentId: doc.id, baseVersion: sync.version() });
        if (res.ok) {
          sync.markPublished();
          done.push(t("publishedPage", { version: res.version }));
        } else if ("conflict" in res) {
          return void toast.error(t("newerVersion"));
        } else return void toast.error(res.error);
      }
      toast.success(docDirty ? t("pageLive", { view: view.label }) : t("themeLive"), { description: t("publishedList", { list: new Intl.ListFormat(locale, { type: "conjunction" }).format(done) }) });
      router.refresh();
    } finally {
      setPublishing(false);
    }
  }, [canPublish, sync, themeSync, themeDirty, docDirty, themeEditor.id, themeEditor.issues.length, site.slug, doc.id, view.label, router, t, locale]);

  const go = useCallback(
    async (key: string) => {
      const saved = (await sync.flush()) && (await themeSync.flush());
      if (!saved && !window.confirm(t("leaveUnsaved"))) return;
      router.push(studioHref(site.slug, key));
    },
    [sync, themeSync, router, site.slug, t],
  );

  // ⌘S saves now — also when focus is inside the canvas iframe.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void Promise.all([sync.flush(), themeSync.flush()]).then(([a, b]) => a && b && toast.success(t("saved"), { duration: 1200 }));
      }
    };
    window.addEventListener("keydown", onKey);
    let frameDoc: Document | null = null;
    const attach = () => {
      const frame = window.document.querySelector<HTMLIFrameElement>("#preview-frame, iframe[title='Preview']");
      const d = frame?.contentDocument ?? null;
      if (d && d !== frameDoc) {
        frameDoc?.removeEventListener("keydown", onKey);
        frameDoc = d;
        d.addEventListener("keydown", onKey);
      }
    };
    const timer = setInterval(attach, 1000);
    attach();
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey);
      frameDoc?.removeEventListener("keydown", onKey);
    };
  }, [sync, themeSync, t]);

  // ⌘Z / ⇧⌘Z drive the theme history while its panel is open (text fields keep native undo).
  useEffect(() => {
    if (!themeActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (key === "y" || e.shiftKey) themeEditor.redo();
      else themeEditor.undo();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [themeActive, themeEditor]);

  // Phones: selecting a block opens its settings.
  useEffect(() => {
    if (!tabletUp && selected) setSheet("fields");
  }, [selected, tabletUp]);

  // New sections go after the selected one (or its top-level ancestor), else at the end.
  const openAddSection = useCallback(() => {
    const { appState, selectedItem, config } = getPuck();
    const content = appState.data.content ?? [];
    let index = content.length;
    let after: string | null = null;
    if (selectedItem) {
      const id = String(selectedItem.props.id);
      const top = content.findIndex((n) => n.props.id === id || JSON.stringify(n.props).includes(`"${id}"`));
      if (top >= 0) {
        index = top + 1;
        const t = content[top]!.type;
        after = config.components[t]?.label ?? t;
      }
    }
    setSheet(null);
    setAddAt({ index, after });
  }, [getPuck]);

  const insertSection = useCallback(
    (entry: SectionEntry) => {
      if (!addAt) return;
      const node = instantiate(registry, entry.type, { preset: entry.preset });
      const { dispatch } = getPuck();
      const index = addAt.index;
      dispatch({
        type: "setData",
        recordHistory: true,
        data: (prev) => {
          const content = [...(prev.content ?? [])];
          content.splice(Math.min(index, content.length), 0, node as (typeof content)[number]);
          return { ...prev, content };
        },
      });
      dispatch({ type: "setUi", ui: { itemSelector: { index, zone: ROOT_ZONE } } });
      setAddAt(null);
      toast.success(t("sectionAdded", { label: entry.label }), { duration: 1500 });
      // Bring the new section into view once the canvas has rendered it.
      setTimeout(() => {
        const frame = window.document.querySelector<HTMLIFrameElement>("#preview-frame, iframe[title='Preview']");
        frame?.contentDocument
          ?.querySelector(`[data-puck-component="${CSS.escape(String(node.props.id))}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 150);
    },
    [addAt, getPuck, t],
  );

  const tvSize = tvSizeOf(viewport);
  const width = viewports.find((v) => v.id === viewport)?.width ?? "100%";
  const isScreen = view.pageKind === "screen";

  const left = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-1 border-b p-1.5" role="tablist">
        {(
          [
            ["sections", t("tabs.sections"), Layers],
            ["add", t("tabs.blocks"), Blocks],
            ...(themeEditor.draft ? ([["theme", t("tabs.theme"), Paintbrush]] as const) : []),
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={leftTab === id}
            onClick={() => setLeftTab(id)}
            className={cn(
              "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors",
              leftTab === id ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" /> {label}
          </button>
        ))}
      </div>
      {leftTab === "theme" ? (
        <div className="min-h-0 flex-1">
          <ThemePanel site={site.slug} siteId={site.id} editor={themeEditor} builder={audience === "builder"} mode={mode} setMode={setMode} />
        </div>
      ) : (
        <div className={cn("studio-puck-panel min-h-0 flex-1 overflow-y-auto", leftTab === "add" && "px-3 py-2")}>
          {leftTab === "sections" ? (
            <>
              <OutlineTunedBadges />
              <Puck.Outline />
            </>
          ) : (
            <>
              {following ? (
                <p className="px-1 pt-1 pb-3 text-xs text-muted-foreground">{t("blocksFollowing")}</p>
              ) : (
                <>
                  <p className="px-1 pt-1 pb-3 text-xs text-muted-foreground">{t("blocksHint")}</p>
                  <Puck.Components />
                </>
              )}
            </>
          )}
        </div>
      )}
      {leftTab === "sections" && !following && (
        <div className="shrink-0 border-t p-2">
          <button
            type="button"
            onClick={openAddSection}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-[13px] font-medium text-primary transition-colors hover:border-primary/50 hover:bg-primary/5"
          >
            <Plus className="size-4" /> {t("addSection")}
          </button>
        </div>
      )}
    </div>
  );

  const right = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-4">
        <SlidersHorizontal className="size-3.5 text-muted-foreground" />
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">{componentLabel ?? (view.resourceKind ? t("viewSettings", { label: view.label }) : t("settings"))}</p>
      </div>
      <div className="studio-puck-panel min-h-0 flex-1 overflow-y-auto">
        <Puck.Fields />
      </div>
    </div>
  );

  return (
    <div className="studio flex h-dvh flex-col overflow-hidden bg-muted/40 text-foreground">
      {/* ------------------------------------------------------ top bar --- */}
      <header className="relative z-20 flex h-14 shrink-0 items-center gap-1.5 border-b bg-background px-2 sm:gap-2 sm:px-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" asChild className="size-9 shrink-0">
              <Link href={exitHref} aria-label={t("exit")}><X /></Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("exit")}</TooltipContent>
        </Tooltip>
        {tabletUp && !wide && (
          <Button variant={leftOpen ? "secondary" : "ghost"} size="icon" className="size-9" aria-label={t("toggleSections")} onClick={() => setLeftOpen((o) => !o)}>
            <PanelLeft />
          </Button>
        )}
        <div className="hidden min-w-0 flex-col leading-tight xl:flex xl:w-56 2xl:w-72">
          <span className="truncate text-[13px] font-semibold">{site.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {theme?.name ?? t("noTheme")}
            {themeDirty && <span className="text-amber-600"> · {t("themeEdited")}</span>}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 justify-center">
          <ViewPicker index={index} current={view} onSelect={go} />
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {tabletUp && (
            <div className="hidden items-center rounded-lg border bg-muted/50 p-0.5 md:flex" role="radiogroup" aria-label={t("previewSize")}>
              {(isScreen ? screenViewports : viewports).map((v) => (
                <Tooltip key={v.id}>
                  <TooltipTrigger asChild>
                    <button
                      role="radio"
                      aria-checked={viewport === v.id}
                      aria-label={t(`viewports.${v.id}`)}
                      onClick={() => setViewport(v.id)}
                      className={cn(
                        "flex h-7 min-w-7 items-center justify-center rounded-md px-1 text-[11px] tabular-nums transition-colors",
                        viewport === v.id ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {v.id === "tv" ? <Tv className="size-3.5" /> : v.id === "tvPortrait" ? <RectangleVertical className="size-3.5" /> : (v.width ?? <Monitor className="size-3.5" />)}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t(`viewports.${v.id}`)}</TooltipContent>
                </Tooltip>
              ))}
            </div>
          )}
          {tabletUp && theme && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button variant="ghost" size="icon" className="size-8" disabled={!pageTransition || !canvasDoc || playing} onClick={playTransition} aria-label={t("playTransition")}>
                    <Clapperboard />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>{pageTransition ? t("playTransitionNamed", { name: pageTransition.name }) : t("noTransition")}</TooltipContent>
            </Tooltip>
          )}
          {dual && tabletUp && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => setMode(mode === "light" ? "dark" : "light")} aria-label={t("toggleMode")}>
                  {mode === "light" ? <Sun /> : <Moon />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{mode === "light" ? t("previewDark") : t("previewLight")}</TooltipContent>
            </Tooltip>
          )}
          <div className="flex items-center">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" disabled={!undo.can} onClick={undo.run} aria-label={undo.label}>
                  <Undo2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{undo.label} <Kbd>⌘Z</Kbd></TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="hidden size-8 sm:inline-flex" disabled={!redo.can} onClick={redo.run} aria-label={redo.label}>
                  <Redo2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{redo.label} <Kbd>⇧⌘Z</Kbd></TooltipContent>
            </Tooltip>
          </div>

          <DocumentPresence documentId={doc.id} />
          <SaveStatus sync={themeActive ? themeSync : sync} compact={!wide} />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8" aria-label={t("moreActions")}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {!tabletUp && (
                <>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">{t("previewSize")}</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={viewport} onValueChange={(v) => setViewport(v as Viewport)}>
                    {(isScreen ? screenViewports : viewports).map((v) => (
                      <DropdownMenuRadioItem key={v.id} value={v.id}>{t(`viewports.${v.id}`)}</DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  <DropdownMenuItem disabled={!redo.can} onSelect={redo.run}><Redo2 /> {redo.label}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem disabled={following} onSelect={() => setHistoryOpen(true)}>
                <History /> {t("versionHistory")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={following} onSelect={() => void sync.flush()}>
                <Check /> {t("saveNow")} <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" disabled={!sync.hasUnpublishedChanges || following} onSelect={() => setConfirmDiscard(true)}>
                <Trash2 /> {t("discard")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={!canPublish ? 0 : -1}>
                <Button
                  size="sm"
                  className="h-8 gap-1.5 px-3"
                  disabled={!canPublish || following || publishing || (!docDirty && !themeDirty) || sync.status === "conflict" || themeSync.status === "conflict"}
                  onClick={publish}
                >
                  {publishing ? <Loader2 className="animate-spin" /> : <Rocket className="sm:hidden" />}
                  <span className="hidden sm:inline">{docDirty || themeDirty ? t("publish") : t("published")}</span>
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {!canPublish
                ? t("publishTip.forbidden")
                : docDirty && themeDirty
                  ? t("publishTip.both")
                  : themeDirty
                    ? t("publishTip.theme")
                    : docDirty
                      ? t("publishTip.page")
                      : t("publishTip.none")}
            </TooltipContent>
          </Tooltip>
        </div>
      </header>

      {lease.role === "follower" && <FollowBar lease={lease} what={view.label} />}

      {/* -------------------------------------------------------- body --- */}
      <div className="relative flex min-h-0 flex-1">
        {wide ? (
          <aside
            className={cn(
              "flex shrink-0 flex-col border-r bg-background transition-[width] duration-200",
              leftTab === "theme" ? "w-80 2xl:w-88 min-[1920px]:w-96" : "w-68 2xl:w-76 min-[1920px]:w-84",
            )}
          >
            {left}
          </aside>
        ) : tabletUp && leftOpen ? (
          <aside className={cn("absolute inset-y-0 left-0 z-10 flex flex-col border-r bg-background shadow-xl", leftTab === "theme" ? "w-80" : "w-72")}>{left}</aside>
        ) : null}

        <main className="relative flex min-w-0 flex-1 flex-col overflow-auto">
          <div className={cn("flex min-h-0 flex-1", tabletUp && "p-3 lg:p-4 min-[1920px]:p-6")}>
            <div
              className="relative mx-auto h-full min-h-0 shrink-0 transition-[width] duration-300 ease-out"
              style={{ width }}
            >
              <div
                className={cn(
                  "studio-canvas relative z-10 h-full overflow-hidden",
                  !tvSize && "bg-background",
                  // A ring, not a border: a border would make the canvas narrower than the breakpoint it shows.
                  tabletUp && !tvSize && "rounded-xl shadow-sm ring-1 ring-border",
                  scrollDrag && "[&_iframe]:pointer-events-none",
                )}
              >
                <TvStage size={tvSize}>
                  <Puck.Preview />
                </TvStage>
              </div>
              <CanvasScrollbar doc={canvasDoc} inset={!tabletUp} onDrag={setScrollDrag} />
            </div>
          </div>
        </main>

        {tabletUp && (
          <aside className="flex w-72 shrink-0 flex-col border-l bg-background lg:w-80 2xl:w-88 min-[1920px]:w-96">{right}</aside>
        )}
      </div>

      {/* phones: bottom bar + sheets */}
      {!tabletUp && (
        <>
          <nav className={cn("grid shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)]", themeEditor.draft ? "grid-cols-4" : "grid-cols-3")}>
            {(
              [
                ["sections", t("tabs.sections"), Layers],
                ["add", t("tabs.add"), Plus],
                ...(themeEditor.draft ? ([["theme", t("tabs.theme"), Paintbrush]] as const) : []),
                ["fields", selected ? t("tabs.editBlock") : t("tabs.settings"), SlidersHorizontal],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => {
                  if (id === "add") return openAddSection();
                  if (id === "sections" || id === "theme") setLeftTab(id);
                  setSheet(id);
                }}
                className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", id === "fields" && selected ? "text-primary" : "text-muted-foreground")}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </nav>
          <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
            <SheetContent side="bottom" onOpenAutoFocus={(e) => e.preventDefault()} className={cn("gap-0 rounded-t-2xl p-0", sheet === "theme" ? "h-[86dvh]" : "h-[72dvh]")}>
              <SheetHeader className="sr-only">
                <SheetTitle>{sheet === "fields" ? t("sheet.fields") : sheet === "add" ? t("sheet.add") : sheet === "theme" ? t("sheet.theme") : t("sheet.sections")}</SheetTitle>
              </SheetHeader>
              <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" aria-hidden />
              <div className="min-h-0 flex-1">
                {sheet === "fields" ? right : sheet === "theme" ? <ThemePanel site={site.slug} siteId={site.id} editor={themeEditor} builder={audience === "builder"} mode={mode} setMode={setMode} /> : left}
              </div>
            </SheetContent>
          </Sheet>
        </>
      )}

      <AddSectionDialog
        open={addAt !== null}
        onOpenChange={(o) => !o && setAddAt(null)}
        siteSlug={site.slug}
        capabilities={site.capabilities}
        insertAfter={addAt?.after ?? null}
        themeName={theme?.name}
        kits={theme?.kits?.map((k) => k.id)}
        onInsert={insertSection}
      />

      <BlockPresenceOverlay documentId={doc.id} />
      <HistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        site={site.slug}
        documentId={doc.id}
        canPublish={canPublish}
        beforeChange={sync.flush}
        onReplaced={replace}
      />

      <ConflictDialog sync={sync} load={() => loadDraftAction(site.slug, doc.id)} onReplaced={replace} />
      {themeEditor.draft && (
        <ConflictDialog sync={themeSync} what="theme" load={() => loadThemeAction(site.slug, themeEditor.id)} onReplaced={themeEditor.replace} />
      )}

      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("discardDialog.title")}</DialogTitle>
            <DialogDescription>
              {t.rich("discardDialog.description", { label: view.label, b: (c) => <strong>{c}</strong> })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDiscard(false)}>{t("discardDialog.keep")}</Button>
            <Button
              variant="destructive"
              onClick={async () => {
                const res = await discardDraftAction(site.slug, doc.id);
                setConfirmDiscard(false);
                if (!res.ok) return toast.error(res.error);
                replace(res);
                toast.success(t("discardDialog.done"));
              }}
            >
              {t("discardDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------- follow bar ---

function FollowBar({ lease, what }: { lease: StudioLease; what: string }) {
  const t = useTranslations("studio.editor.follow");
  const h = lease.holder;
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    setBusy(true);
    try {
      const res = await lease.request();
      if (!res.granted && res.holder) toast(t("asked", { name: res.holder.name }), { duration: 2500 });
    } catch {
      toast.error(t("unreachable"));
    } finally {
      setBusy(false);
    }
  };
  const sameUser = h && lease.holder?.userId === lease.self;
  const label = !h ? t("nobody", { what }) : sameUser ? t("otherTab", { what }) : t("someone", { name: h.name, what });
  const action = !h ? t("start") : sameUser ? t("editHere") : lease.requested ? t("requested") : t("request");
  return (
    <div role="status" className="flex shrink-0 items-center gap-2 border-b bg-muted/60 px-3 py-1.5 text-[13px] sm:px-4">
      <span className="size-2 shrink-0 rounded-full" style={{ background: h ? peerColor(h.userId) : "var(--muted-foreground)" }} />
      <Eye className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Button size="sm" variant="outline" className="h-7" disabled={busy || (lease.requested && !!h && !sameUser)} onClick={ask}>
        {busy && <Loader2 className="animate-spin" />} {action}
      </Button>
    </div>
  );
}

// ------------------------------------------------------------ save status ---

function SaveStatus({ sync, compact }: { sync: DocumentSync; compact: boolean }) {
  const t = useTranslations("studio.editor.save");
  const locale = useLocale();
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(timer);
  }, []);

  const map = {
    saved: { icon: <Check className="size-3.5 text-emerald-600" />, text: t("saved"), hint: sync.savedAt ? t("savedAgo", { when: relativeTime(sync.savedAt, locale) }) : t("upToDate") },
    dirty: { icon: <span className="size-2 rounded-full bg-amber-500" />, text: t("unsaved"), hint: t("unsavedHint") },
    saving: { icon: <Loader2 className="size-3.5 animate-spin" />, text: t("saving"), hint: t("savingHint") },
    error: { icon: <CloudOff className="size-3.5 text-destructive" />, text: t("failed"), hint: sync.error ?? t("failedHint") },
    conflict: { icon: <AlertTriangle className="size-3.5 text-amber-600" />, text: t("conflict"), hint: t("conflictHint") },
  }[sync.status];

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => sync.status === "error" && void sync.flush()}
          className="flex h-8 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted-foreground tabular-nums hover:bg-muted"
          aria-live="polite"
        >
          {map.icon}
          {!compact && <span className="hidden sm:inline">{map.text}</span>}
        </button>
      </TooltipTrigger>
      <TooltipContent>{map.hint}</TooltipContent>
    </Tooltip>
  );
}

// --------------------------------------------------------------- conflict ---

function ConflictDialog({
  sync,
  load,
  what = "page",
  onReplaced,
}: {
  sync: DocumentSync;
  load: () => Promise<{ ok: true; data: unknown; version: number; hasUnpublishedChanges: boolean } | { ok: false; error: string }>;
  what?: "page" | "theme";
  onReplaced: (next: { data: unknown; version: number; hasUnpublishedChanges: boolean }) => void;
}) {
  const t = useTranslations("studio.editor.conflict");
  const locale = useLocale();
  const [busy, setBusy] = useState<null | "theirs" | "mine">(null);
  const c = sync.conflict;
  return (
    <Dialog open={!!c}>
      <DialogContent showCloseButton={false} className="sm:max-w-md" onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><AlertTriangle className="size-4 text-amber-600" /> {what === "theme" ? t("titleTheme") : t("titlePage")}</DialogTitle>
          <DialogDescription>
            {t("description", { name: c?.updatedByName ?? t("someone"), when: c ? relativeTime(c.updatedAt, locale) : "" })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={async () => {
              setBusy("theirs");
              const res = await load();
              setBusy(null);
              if (!res.ok) return toast.error(res.error);
              onReplaced(res);
            }}
          >
            {busy === "theirs" && <Loader2 className="animate-spin" />} {t("theirs")}
          </Button>
          <Button
            disabled={!!busy}
            onClick={async () => {
              setBusy("mine");
              await sync.overwrite();
              setBusy(null);
            }}
          >
            {busy === "mine" && <Loader2 className="animate-spin" />} {t("mine")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
