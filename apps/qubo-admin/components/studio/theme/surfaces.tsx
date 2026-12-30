"use client";

import { gradientKinds, type Gradient, type Mode, type Theme } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { X } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Group, SliderField, uniqueSlug } from "./controls";
import { AddButton, duplicateIn, NameInput, PaintField, PresetRows, type ThemeUpdate } from "./design-controls";
import { ThemeScope } from "./preview";
import { SurfaceEditor, SurfaceList } from "./surface-presets";
import { useCopyName } from "./use-labels";

/** A themed box painted with the compiled `[data-gradient]` rule, so it is the real output. */
export function GradientSwatch({ theme, mode, id, className, children }: { theme: Theme; mode: Mode; id: string; className?: string; children?: React.ReactNode }) {
  return (
    <ThemeScope theme={theme} mode={mode} className={cn("overflow-hidden rounded-md ring-1 ring-border", className)} style={{ background: "var(--qb-background)" }}>
      <div data-gradient={id} className="size-full">{children}</div>
    </ThemeScope>
  );
}

/** Layered surfaces, and the gradients they and the sections can use. */
export function SurfacesPage({ theme, update, mode, site }: { theme: Theme; update: ThemeUpdate; mode: Mode; site: { slug: string; id: string } }) {
  const [open, setOpen] = useState<{ list: "presets" | "gradients"; id: string } | null>(null);
  const surface = open?.list === "presets" ? theme.surfaces.presets.find((s) => s.id === open.id) : undefined;
  if (surface) {
    return (
      <SurfaceEditor
        key={surface.id}
        theme={theme}
        mode={mode}
        site={site}
        surface={surface}
        onBack={() => setOpen(null)}
        onChange={(s, key) => update((th) => ({ ...th, surfaces: { ...th.surfaces, presets: th.surfaces.presets.map((x) => (x.id === s.id ? s : x)) } }), key && `surface-${s.id}-${key}`)}
      />
    );
  }
  const gradient = open?.list === "gradients" && theme.surfaces.gradients.some((g) => g.id === open.id) ? open.id : null;
  return (
    <>
      {!gradient && <SurfaceList theme={theme} update={update} mode={mode} onOpen={(id) => setOpen({ list: "presets", id })} />}
      <Gradients theme={theme} update={update} mode={mode} open={gradient} setOpen={(id) => setOpen(id ? { list: "gradients", id } : null)} />
    </>
  );
}

function Gradients({ theme, update, mode, open, setOpen }: { theme: Theme; update: ThemeUpdate; mode: Mode; open: string | null; setOpen: (id: string | null) => void }) {
  const t = useTranslations("studio.theme.surfaces");
  const copyName = useCopyName();
  const list = theme.surfaces.gradients;
  const setList = (fn: (l: Gradient[]) => Gradient[], key?: string) => update((th) => ({ ...th, surfaces: { ...th.surfaces, gradients: fn(th.surfaces.gradients) } }), key);
  const current = list.find((g) => g.id === open);

  if (current) {
    return <GradientEditor theme={theme} mode={mode} gradient={current} onBack={() => setOpen(null)} onChange={(g, key) => setList((l) => l.map((x) => (x.id === g.id ? g : x)), key)} />;
  }

  return (
    <Group title={t("title")} description={t("description")}>
      <PresetRows
        items={list}
        preview={(g) => <GradientSwatch theme={theme} mode={mode} id={g.id} className="h-9 w-14" />}
        meta={(g) => `${t(`kinds.${g.kind}`)} · ${t("stops", { count: g.stops.length })}`}
        onOpen={setOpen}
        onDuplicate={(id) => {
          const r = duplicateIn(list, id, copyName);
          setList(() => r.list);
          setOpen(r.id);
        }}
        onDelete={(id) => setList((l) => l.filter((g) => g.id !== id))}
      />
      <AddButton
        label={t("new")}
        onClick={() => {
          const id = uniqueSlug("gradient", list.map((g) => g.id));
          setList((l) => [
            ...l,
            { id, name: t("new"), kind: "linear", angle: 180, x: 50, y: 0, size: 4, stops: [{ role: "primary", alpha: 0.2, at: 0 }, { role: "background", alpha: 0, at: 100 }] },
          ]);
          setOpen(id);
        }}
      />
    </Group>
  );
}

function GradientEditor({ theme, mode, gradient: g, onChange, onBack }: { theme: Theme; mode: Mode; gradient: Gradient; onChange: (g: Gradient, key?: string) => void; onBack: () => void }) {
  const t = useTranslations("studio.theme.surfaces");
  const set = (patch: Partial<Gradient>, key?: string) => onChange({ ...g, ...patch }, key);
  const setStop = (i: number, patch: Partial<Gradient["stops"][number]>, key?: string) => set({ stops: g.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }, key);
  return (
    <div>
      <div className="sticky top-0 z-[5] border-b bg-background p-4">
        <GradientSwatch theme={theme} mode={mode} id={g.id} className="aspect-[16/9] w-full">
          <div className="flex size-full flex-col justify-end gap-1 p-4" style={{ color: "var(--qb-heading)" }}>
            <span className="qb-font-heading" style={{ fontSize: 20, lineHeight: 1.15 }}>{t("sampleTitle")}</span>
            <span className="qb-font-body" style={{ fontSize: 12, color: "var(--qb-text-muted)" }}>{t("sampleBody")}</span>
          </div>
        </GradientSwatch>
        <button type="button" onClick={onBack} className="mt-2 text-xs text-muted-foreground hover:text-foreground">{t("all")}</button>
      </div>
      <Group>
        <NameInput value={g.name} onChange={(name) => set({ name }, "name")} />
        <ToggleGroup type="single" variant="outline" size="sm" value={g.kind} onValueChange={(v) => v && set({ kind: v as Gradient["kind"] })} className="w-full">
          {gradientKinds.map((k) => <ToggleGroupItem key={k} value={k} className="flex-1 text-xs">{t(`kinds.${k}`)}</ToggleGroupItem>)}
        </ToggleGroup>
        {g.kind !== "radial" && <SliderField label={t("angle")} value={g.angle} min={0} max={360} step={5} format={(v) => `${v}°`} onChange={(angle) => set({ angle }, "angle")} />}
        {g.kind === "stripes" && <SliderField label={t("period")} value={g.size} min={2} max={64} format={(v) => `${v}px`} onChange={(size) => set({ size }, "size")} />}
        {g.kind !== "linear" && g.kind !== "stripes" && (
          <div className="grid grid-cols-2 gap-3">
            <SliderField label={t("centreX")} value={g.x} min={0} max={100} format={(v) => `${v}%`} onChange={(x) => set({ x }, "x")} />
            <SliderField label={t("centreY")} value={g.y} min={0} max={100} format={(v) => `${v}%`} onChange={(y) => set({ y }, "y")} />
          </div>
        )}
      </Group>
      <Group title={t("stopsTitle")} description={t("stopsDescription")}>
        {g.stops.map((s, i) => (
          <div key={i} className="relative space-y-2 rounded-lg border p-3">
            {g.stops.length > 2 && (
              <button type="button" onClick={() => set({ stops: g.stops.filter((_, j) => j !== i) })} className="absolute top-2 right-2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("removeStop", { n: i + 1 })}>
                <X className="size-3.5" />
              </button>
            )}
            <PaintField theme={theme} mode={mode} label={t("stop", { n: i + 1 })} value={s} onChange={(p) => setStop(i, p, `stop-${i}`)} />
            <SliderField label={t("position")} value={s.at} min={0} max={100} format={(v) => `${v}%`} onChange={(at) => setStop(i, { at }, `stop-at-${i}`)} />
          </div>
        ))}
        {g.stops.length < 6 && (
          <AddButton label={t("addStop")} onClick={() => set({ stops: [...g.stops, { role: "background", alpha: 0, at: 100 }] })} />
        )}
      </Group>
    </div>
  );
}
