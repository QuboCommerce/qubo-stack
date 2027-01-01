"use client";

import { SurfaceLayers, valueAt, type Responsive } from "@qubo/blocks";
import {
  blendModes,
  MAX_SURFACE_LAYERS,
  surfaceAnchors,
  SurfaceLayerSchema,
  surfaceLayerKinds,
  type BrandAsset,
  type Mode,
  type Surface,
  type SurfaceLayer,
  type SurfaceLayerKind,
  type Theme,
} from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { ArrowDown, ArrowUp, ChevronRight, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { QuickPick } from "@/components/media/quick-pick";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BreakpointSteps, useCanvasBreakpoint } from "../breakpoint-steps";
import { Field, Group, SliderField, uniqueSlug } from "./controls";
import { AddButton, duplicateIn, NameInput, PaintField, PresetRows, type ThemeUpdate } from "./design-controls";
import { ThemeScope } from "./preview";
import { useCopyName } from "./use-labels";

type LayerOf<K extends SurfaceLayerKind> = Extract<SurfaceLayer, { kind: K }>;
type MediaSlot = "media" | "mediaWide";

const percent = (v: number) => `${v}%`;
const share = (v: number) => `${Math.round(v * 100)}%`;

/** A layer fixed to the screen would measure the admin window: in a swatch it measures the swatch. */
export const swatchLayers = "[&>.qb-surface-layer]:bg-scroll!";

/** The surface over a scheme's background, painted by the compiled rules the site uses. */
export function SurfaceSwatch({ theme, mode, surface, scheme, className, children }: { theme: Theme; mode: Mode; surface: string; scheme?: string; className?: string; children?: ReactNode }) {
  return (
    <ThemeScope theme={theme} mode={mode} scheme={scheme} className={cn("overflow-hidden rounded-md ring-1 ring-border", className)} style={{ background: "var(--qb-background)" }}>
      <div data-surface-host="" className={cn("size-full", swatchLayers)}>
        <SurfaceLayers theme={theme} surface={surface} />
        {children}
      </div>
    </ThemeScope>
  );
}

const newLayer = (kind: SurfaceLayerKind, theme: Theme): SurfaceLayer =>
  SurfaceLayerSchema.parse({
    kind,
    ...(kind === "gradient" ? { gradient: theme.surfaces.gradients[0]?.id ?? "" } : {}),
    ...(kind === "radial" ? { stops: [{ paint: { role: "accent", alpha: 0.4 }, at: 0 }, { paint: { role: "accent", alpha: 0 }, at: 70 }] } : {}),
    ...(kind === "noise" ? { opacity: 0.25, blend: "overlay" } : {}),
    ...(kind === "sparkle" ? { opacity: 0.5, blend: "soft-light" } : {}),
  });

export function SurfaceList({ theme, update, mode, onOpen }: { theme: Theme; update: ThemeUpdate; mode: Mode; onOpen: (id: string) => void }) {
  const t = useTranslations("studio.theme.surfaces.presets");
  const copyName = useCopyName();
  const list = theme.surfaces.presets;
  const setList = (presets: Surface[]) => update((th) => ({ ...th, surfaces: { ...th.surfaces, presets } }));
  return (
    <Group title={t("title")} description={t("description")}>
      <PresetRows
        items={list}
        preview={(s) => <SurfaceSwatch theme={theme} mode={mode} surface={s.id} className="h-9 w-14" />}
        meta={(s) => t("layers", { count: s.layers.length })}
        onOpen={onOpen}
        onDuplicate={(id) => {
          const r = duplicateIn(list, id, copyName);
          setList(r.list);
          if (r.id) onOpen(r.id);
        }}
        onDelete={(id) => setList(list.filter((s) => s.id !== id))}
      />
      <AddButton
        label={t("new")}
        onClick={() => {
          const id = uniqueSlug("surface", list.map((s) => s.id));
          setList([...list, { id, name: t("new"), layers: [newLayer("noise", theme)] }]);
          onOpen(id);
        }}
      />
    </Group>
  );
}

export function SurfaceEditor({ theme, mode, site, surface, onChange, onBack }: { theme: Theme; mode: Mode; site: { slug: string; id: string }; surface: Surface; onChange: (s: Surface, key?: string) => void; onBack: () => void }) {
  const t = useTranslations("studio.theme.surfaces");
  const tp = useTranslations("studio.theme.surfaces.presets");
  const [scheme, setScheme] = useState(theme.defaultScheme);
  const [open, setOpen] = useState<number | null>(surface.layers.length === 1 ? 0 : null);
  const [picking, setPicking] = useState<{ layer: number; slot: MediaSlot } | null>(null);
  const { layers } = surface;
  const setLayers = (next: SurfaceLayer[], key?: string) => onChange({ ...surface, layers: next }, key);
  const setLayer = (i: number, next: SurfaceLayer, key?: string) => setLayers(layers.map((l, j) => (j === i ? next : l)), key && `layer-${i}-${key}`);
  const move = (i: number, by: number) => {
    const next = [...layers];
    next.splice(i + by, 0, ...next.splice(i, 1));
    setLayers(next);
    if (open === i) setOpen(i + by);
    else if (open === i + by) setOpen(i);
  };
  const shown = theme.schemes.some((s) => s.id === scheme) ? scheme : theme.defaultScheme;
  // Listed like the drawing is stacked: the layer on top comes first.
  const stack = layers.map((layer, i) => ({ layer, i })).reverse();

  return (
    <div>
      <div className="sticky top-0 z-[5] border-b bg-background p-4">
        <SurfaceSwatch theme={theme} mode={mode} surface={surface.id} scheme={shown} className="aspect-[16/9] w-full">
          <div className="flex size-full flex-col justify-end gap-1 p-4" style={{ color: "var(--qb-heading)" }}>
            <span className="qb-font-heading" style={{ fontSize: 20, lineHeight: 1.15 }}>{t("sampleTitle")}</span>
            <span className="qb-font-body" style={{ fontSize: 12, color: "var(--qb-text-muted)" }}>{tp("sampleBody")}</span>
          </div>
        </SurfaceSwatch>
        <div role="group" aria-label={tp("schemes")} className="mt-2 flex flex-wrap gap-1.5">
          {theme.schemes.map((s) => (
            <button key={s.id} type="button" title={s.name} aria-label={s.name} aria-pressed={s.id === shown} onClick={() => setScheme(s.id)} className="rounded-md outline-offset-2 focus-visible:outline-2 aria-pressed:outline-2 aria-pressed:outline-primary">
              <SurfaceSwatch theme={theme} mode={mode} surface={surface.id} scheme={s.id} className="h-7 w-11" />
            </button>
          ))}
        </div>
        <button type="button" onClick={onBack} className="mt-2 text-xs text-muted-foreground hover:text-foreground">{tp("all")}</button>
      </div>
      <Group>
        <NameInput value={surface.name} onChange={(name) => onChange({ ...surface, name }, "name")} />
      </Group>
      <Group title={tp("layersTitle")} description={tp("layersDescription")}>
        <ol className="space-y-2">
          {stack.map(({ layer, i }) => {
            const name = tp(`kinds.${layer.kind}`);
            const n = i + 1;
            return (
              <li key={i} data-surface-row={i} className="rounded-lg border">
                <div className="flex items-center gap-0.5 p-1.5">
                  <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left text-[13px] font-medium">
                    <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open === i && "rotate-90")} />
                    <span className="truncate">{name}</span>
                    <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{share(layer.opacity)}</span>
                  </button>
                  <Button variant="ghost" size="icon" className="size-7" disabled={i === layers.length - 1} onClick={() => move(i, 1)} aria-label={tp("moveUp", { name, n })}><ArrowUp className="size-3.5" /></Button>
                  <Button variant="ghost" size="icon" className="size-7" disabled={i === 0} onClick={() => move(i, -1)} aria-label={tp("moveDown", { name, n })}><ArrowDown className="size-3.5" /></Button>
                  <Button variant="ghost" size="icon" className="size-7" onClick={() => { setLayers(layers.filter((_, j) => j !== i)); setOpen(null); }} aria-label={tp("remove", { name, n })}><Trash2 className="size-3.5" /></Button>
                </div>
                {open === i && (
                  <div className="space-y-4 border-t p-3">
                    <LayerFields theme={theme} mode={mode} layer={layer} onChange={(l, key) => setLayer(i, l, key)} onPick={(slot) => setPicking({ layer: i, slot })} />
                    <SliderField label={tp("opacity")} value={layer.opacity} min={0} max={1} step={0.01} format={share} onChange={(opacity) => setLayer(i, { ...layer, opacity }, "opacity")} />
                    <Choice label={tp("blend")} value={layer.blend} options={blendModes.map((b) => [b, tp(`blends.${b}`)])} onChange={(blend) => setLayer(i, { ...layer, blend })} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {layers.length < MAX_SURFACE_LAYERS ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 w-full justify-center gap-1.5 border-dashed text-xs"><Plus className="size-3.5" /> {tp("addLayer")}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center">
              {surfaceLayerKinds.map((kind) => (
                <DropdownMenuItem key={kind} onSelect={() => { setLayers([...layers, newLayer(kind, theme)]); setOpen(layers.length); }}>{tp(`kinds.${kind}`)}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <p className="text-xs text-muted-foreground">{tp("full", { count: MAX_SURFACE_LAYERS })}</p>
        )}
      </Group>
      <QuickPick
        open={!!picking}
        onOpenChange={(o) => !o && setPicking(null)}
        site={site.slug}
        siteId={site.id}
        kind="image"
        lens="design"
        title={picking ? tp(picking.slot) : undefined}
        onPick={([item]) => {
          const layer = picking && layers[picking.layer];
          if (!item || !picking || layer?.kind !== "art") return;
          const asset: BrandAsset = { assetId: item.id, url: item.url, alt: "", ...(item.width && item.height ? { width: item.width, height: item.height } : {}) };
          setLayer(picking.layer, { ...layer, [picking.slot]: asset });
          setPicking(null);
        }}
      />
    </div>
  );
}

function Choice<V extends string>({ label, hint, value, options, onChange }: { label: string; hint?: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <Field label={label} hint={hint}>
      <Select value={value} onValueChange={(v) => onChange(v as V)}>
        <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label={label}><SelectValue placeholder={value} /></SelectTrigger>
        <SelectContent position="popper" className="max-h-80">
          {options.map(([v, name]) => <SelectItem key={v} value={v} className="text-xs">{name}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  );
}

function LayerFields({ theme, mode, layer, onChange, onPick }: { theme: Theme; mode: Mode; layer: SurfaceLayer; onChange: (l: SurfaceLayer, key?: string) => void; onPick: (slot: MediaSlot) => void }) {
  const t = useTranslations("studio.theme.surfaces.presets");
  const px = (v: number) => `${v}px`;
  switch (layer.kind) {
    case "gradient":
      return <Choice label={t("kinds.gradient")} value={layer.gradient} options={theme.surfaces.gradients.map((g) => [g.id, g.name])} onChange={(gradient) => onChange({ ...layer, gradient })} />;
    case "radial":
      return <RadialFields theme={theme} mode={mode} layer={layer} onChange={onChange} />;
    case "noise":
      return (
        <>
          <SliderField label={t("frequency")} hint={t("frequencyHint")} value={layer.frequency} min={0.3} max={1.5} step={0.05} onChange={(frequency) => onChange({ ...layer, frequency }, "frequency")} />
          <SliderField label={t("octaves")} value={layer.octaves} min={1} max={6} onChange={(octaves) => onChange({ ...layer, octaves }, "octaves")} />
          <SliderField label={t("tile")} value={layer.tile} min={64} max={1200} format={px} onChange={(tile) => onChange({ ...layer, tile }, "tile")} />
        </>
      );
    case "sparkle":
      return (
        <>
          <SliderField label={t("density")} value={layer.density} min={4} max={24} onChange={(density) => onChange({ ...layer, density }, "density")} />
          <SliderField label={t("dotSize")} value={layer.size} min={0.5} max={4} step={0.1} format={px} onChange={(size) => onChange({ ...layer, size }, "size")} />
          <SliderField label={t("tile")} value={layer.tile} min={64} max={600} format={px} onChange={(tile) => onChange({ ...layer, tile }, "tile")} />
        </>
      );
    case "art":
      return <ArtFields layer={layer} onChange={onChange} onPick={onPick} />;
  }
}

function RadialFields({ theme, mode, layer: l, onChange }: { theme: Theme; mode: Mode; layer: LayerOf<"radial">; onChange: (l: SurfaceLayer, key?: string) => void }) {
  const t = useTranslations("studio.theme.surfaces");
  const tp = useTranslations("studio.theme.surfaces.presets");
  const setStop = (i: number, patch: Partial<(typeof l.stops)[number]>, key: string) => onChange({ ...l, stops: l.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }, key);
  const size = l.size === "farthest-corner" ? null : l.size;
  return (
    <>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        className="w-full"
        aria-label={tp("shape")}
        value={l.shape}
        onValueChange={(v) => v && onChange({ ...l, shape: v as typeof l.shape, size: v === "circle" ? "farthest-corner" : (size ?? { x: 60, y: 40 }) })}
      >
        <ToggleGroupItem value="circle" className="flex-1 text-xs">{tp("shapes.circle")}</ToggleGroupItem>
        <ToggleGroupItem value="ellipse" className="flex-1 text-xs">{tp("shapes.ellipse")}</ToggleGroupItem>
      </ToggleGroup>
      <div className="grid grid-cols-2 gap-3">
        <SliderField label={t("centreX")} value={l.at.x} min={0} max={100} format={percent} onChange={(x) => onChange({ ...l, at: { ...l.at, x } }, "x")} />
        <SliderField label={t("centreY")} value={l.at.y} min={0} max={100} format={percent} onChange={(y) => onChange({ ...l, at: { ...l.at, y } }, "y")} />
        {l.shape === "ellipse" && size && (
          <>
            <SliderField label={tp("width")} value={size.x} min={1} max={200} format={percent} onChange={(x) => onChange({ ...l, size: { ...size, x } }, "w")} />
            <SliderField label={tp("height")} value={size.y} min={1} max={200} format={percent} onChange={(y) => onChange({ ...l, size: { ...size, y } }, "h")} />
          </>
        )}
      </div>
      {l.stops.map((s, i) => (
        <div key={i} className="relative space-y-2 rounded-lg border p-3">
          {l.stops.length > 2 && (
            <button type="button" onClick={() => onChange({ ...l, stops: l.stops.filter((_, j) => j !== i) })} className="absolute top-2 right-2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("removeStop", { n: i + 1 })}>
              <X className="size-3.5" />
            </button>
          )}
          <PaintField theme={theme} mode={mode} label={t("stop", { n: i + 1 })} value={s.paint} onChange={(paint) => setStop(i, { paint }, `stop-${i}`)} />
          <SliderField label={t("position")} value={s.at} min={0} max={100} format={percent} onChange={(at) => setStop(i, { at }, `stop-at-${i}`)} />
        </div>
      ))}
      {l.stops.length < 6 && <AddButton label={t("addStop")} onClick={() => onChange({ ...l, stops: [...l.stops, { paint: { role: l.stops.at(-1)!.paint.role, alpha: 0 }, at: 100 }] })} />}
      <Choice label={tp("attach")} hint={tp("attachHint")} value={l.attach} options={(["section", "page", "viewport"] as const).map((a) => [a, tp(`attaches.${a}`)])} onChange={(attach) => onChange({ ...l, attach })} />
    </>
  );
}

function ArtFields({ layer: l, onChange, onPick }: { layer: LayerOf<"art">; onChange: (l: SurfaceLayer, key?: string) => void; onPick: (slot: MediaSlot) => void }) {
  const t = useTranslations("studio.theme.surfaces.presets");
  const to = useTranslations("studio.theme.surfaces.presets.anchors");
  const { breakpoint } = useCanvasBreakpoint();
  const minHeight = l.minHeight ?? { base: 0 };
  const setMinHeight = (v: Responsive<number>) => onChange({ ...l, minHeight: Object.values(v).some(Boolean) ? v : undefined }, "min-height");
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {(["media", "mediaWide"] as const).map((slot) => {
          const asset = l[slot];
          return (
            <div key={slot} className="space-y-1.5">
              <p className="text-xs font-medium">{t(slot)}</p>
              <div className="group relative">
                <button type="button" onClick={() => onPick(slot)} aria-label={t("choose", { slot: t(slot) })} className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground hover:border-foreground/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {asset?.url ? <img src={asset.url} alt="" className="size-full object-contain" /> : <ImagePlus className="size-4" />}
                </button>
                {asset && (
                  <button type="button" onClick={() => onChange({ ...l, [slot]: null })} aria-label={t("clear", { slot: t(slot) })} className="absolute top-1 right-1 rounded bg-background/90 p-1 text-muted-foreground hover:text-foreground">
                    <X className="size-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t("mediaHint")}</p>
      <Choice label={t("fit")} value={l.fit} options={(["cover", "contain", "stretch"] as const).map((f) => [f, t(`fits.${f}`)])} onChange={(fit) => onChange({ ...l, fit })} />
      {l.fit !== "stretch" && <Choice label={t("position")} value={l.position} options={surfaceAnchors.map((a) => [a, to(a)])} onChange={(position) => onChange({ ...l, position })} />}
      <div>
        <Field label={t("minHeight")} hint={t("minHeightHint")}>
          <Input type="number" min={0} max={2000} step={10} className="h-8 text-xs" aria-label={t("minHeight")} value={valueAt(minHeight, breakpoint)} onChange={(e) => setMinHeight({ ...minHeight, [breakpoint]: Math.min(2000, Math.max(0, Math.round(Number(e.target.value)) || 0)) })} />
        </Field>
        <BreakpointSteps label={t("minHeight")} value={minHeight} onChange={setMinHeight} />
      </div>
      <Choice label={t("flip")} value={l.flip} options={(["none", "x", "y", "both"] as const).map((f) => [f, t(`flips.${f}`)])} onChange={(flip) => onChange({ ...l, flip })} />
      <Choice label={t("clip")} value={l.clipTo} options={(["full", "top", "bottom"] as const).map((c) => [c, t(`clips.${c}`)])} onChange={(clipTo) => onChange({ ...l, clipTo })} />
    </>
  );
}
