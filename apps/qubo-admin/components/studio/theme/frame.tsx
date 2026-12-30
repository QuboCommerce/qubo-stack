"use client";

import { SurfaceLayers, valueAt, type Responsive } from "@qubo/blocks";
import {
  applyMix,
  breakpoints,
  formatOklch,
  frameLengthPx,
  normalizeRef,
  parseColor,
  radiusSteps,
  spaceSteps,
  tokenHex,
  type Frame,
  type Mode,
  type RadiusStepOrPx,
  type Shadow,
  type SpaceStep,
  type SpaceStepOrPx,
  type Theme,
} from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BreakpointSteps, useCanvasBreakpoint } from "../breakpoint-steps";
import { Field, Group, TokenSelect } from "./controls";
import { ThemeScope } from "./preview";
import { swatchLayers } from "./surface-presets";

const NONE = "__none";
const EXACT = "__px";

type Scale = "gap" | "radius";
type Length = SpaceStepOrPx | RadiusStepOrPx;
const stepsOf = { gap: Object.keys(spaceSteps) as SpaceStep[], radius: radiusSteps };
const maxPx = { gap: 400, radius: 200 };

/** Viewport width the current breakpoint is previewed at. */
const previewWidth = (bp: keyof typeof breakpoints) => breakpoints[bp] || 375;

/** A length per screen width: the theme's scale first, an exact number of px when the scale has no match. */
function LengthField({ theme, label, hint, scale, value, onChange }: { theme: Theme; label: string; hint?: string; scale: Scale; value: Responsive<Length>; onChange: (v: Responsive<Length>) => void }) {
  const t = useTranslations("studio.theme.frame");
  const { breakpoint } = useCanvasBreakpoint();
  const current = valueAt(value, breakpoint);
  const px = (v: Length) => frameLengthPx(theme, v, scale, previewWidth(breakpoint));
  const set = (v: Length) => onChange({ ...value, [breakpoint]: v });
  const exact = "px" in current;
  return (
    <div data-frame-field={label}>
      <Field label={label} hint={hint}>
        <div className="flex gap-2">
          <Select value={exact ? EXACT : current.step} onValueChange={(v) => set(v === EXACT ? { px: Math.min(maxPx[scale], Math.round(px(current))) } : ({ step: v } as Length))}>
            <SelectTrigger size="sm" className="h-8 min-w-0 flex-1 text-xs" aria-label={label}><SelectValue /></SelectTrigger>
            <SelectContent position="popper" className="max-h-80">
              {stepsOf[scale].map((step) => (
                <SelectItem key={step} value={step} className="text-xs">
                  {step === "none" ? t("none") : step === "full" ? t("full") : t("step", { step, px: Math.round(px({ step } as Length)) })}
                </SelectItem>
              ))}
              <SelectSeparator />
              <SelectItem value={EXACT} className="text-xs">{t("exact")}</SelectItem>
            </SelectContent>
          </Select>
          {exact && (
            <Input
              type="number"
              min={0}
              max={maxPx[scale]}
              value={current.px}
              aria-label={t("exactOf", { field: label })}
              className="h-8 w-20 text-xs"
              onChange={(e) => set({ px: Math.min(maxPx[scale], Math.max(0, Number(e.target.value) || 0)) })}
            />
          )}
        </div>
      </Field>
      <BreakpointSteps label={label} value={value} onChange={onChange} />
    </div>
  );
}

function NamedSelect({ label, value, none, items, onChange }: { label: string; value: string; none: string; items: { id: string; name: string }[]; onChange: (id: string) => void }) {
  return (
    <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label={label}><SelectValue placeholder={value} /></SelectTrigger>
      <SelectContent position="popper" className="max-h-80">
        <SelectItem value={NONE} className="text-xs">{none}</SelectItem>
        {items.map((i) => <SelectItem key={i.id} value={i.id} className="text-xs">{i.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Two palette colours behind a switch; off keeps the browser's own. */
function ColourPair<K extends string>({ theme, label, hint, value, start, names, onChange }: { theme: Theme; label: string; hint: string; value: Record<K, string> | null; start: Record<K, string>; names: Record<K, string>; onChange: (v: Record<K, string> | null) => void }) {
  return (
    <div className="space-y-2">
      <Field label={label} hint={hint} inline>
        <Switch checked={Boolean(value)} onCheckedChange={(on) => onChange(on ? start : null)} aria-label={label} />
      </Field>
      {value && (
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(names) as K[]).map((k) => (
            <Field key={k} label={names[k]}>
              <TokenSelect theme={theme} value={value[k]} onChange={(token) => token && onChange({ ...value, [k]: token })} ariaLabel={`${label}: ${names[k]}`} />
            </Field>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The page at the screen width being edited, shrunk to the panel. Lengths are
 * worked out for that width and written as a share of the drawing's width: the
 * compiled variables follow the admin's own viewport.
 */
function FrameMiniature({ theme, mode }: { theme: Theme; mode: Mode }) {
  const t = useTranslations("studio.theme.frame");
  const { breakpoint } = useCanvasBreakpoint();
  const { frame } = theme;
  const width = previewWidth(breakpoint);
  const share = (px: number) => `${(px / width) * 100}cqw`;
  const length = (value: Responsive<Length>, scale: Scale) => share(Math.min(frameLengthPx(theme, valueAt(value, breakpoint), scale, width), width));
  const cards = frame.mode === "cards";
  const shadow = theme.shape.shadows.find((s) => s.id === frame.shadow);
  const card: CSSProperties = cards
    ? { marginInline: length(frame.gutter, "gap"), borderRadius: length(frame.radius, "radius"), boxShadow: shadow && scaledShadow(theme, shadow, share) }
    : {};
  const colour = (id: string | undefined) => (id ? tokenHex(theme, id) : undefined);

  return (
    <figure aria-label={t("preview")}>
      <div className={cn("mx-auto overflow-hidden rounded-md ring-1 ring-border transition-[width]", width < 640 ? "w-1/2" : "w-full")} style={{ containerType: "inline-size", background: colour(frame.viewportColor) ?? "#fff" }}>
        <div className="flex">
          <div className="min-w-0 flex-1">
            <ThemeScope theme={theme} mode={mode} scheme={frame.canvasScheme || theme.defaultScheme} className="overflow-hidden" style={{ borderRadius: length(frame.viewportRadius, "radius") }}>
              <div data-surface-host="" className={swatchLayers}>
                <SurfaceLayers theme={theme} surface={frame.canvasSurface} />
                <Lines className="flex items-center justify-between px-[6%] py-2" widths={["18%", "30%"]} />
                <div className="px-[6%] py-3">
                  <Lines widths={["55%", "75%", "40%"]} mark={colour(frame.selection?.background)} />
                </div>
                {[0, 1].map((i) => (
                  <div key={i} data-theme={theme.id} data-mode={mode}>
                    <div data-scheme={theme.defaultScheme} className="px-[6%] py-4" style={{ ...card, ...(cards && i ? { marginTop: length(frame.gap, "gap") } : {}) }}>
                      <Lines widths={i ? ["35%", "60%"] : ["45%", "70%", "65%"]} />
                    </div>
                  </div>
                ))}
                <div className="px-[6%] py-3">
                  <Lines widths={["25%"]} />
                </div>
              </div>
            </ThemeScope>
          </div>
          {frame.scrollbar && (
            <div className="w-1.5 shrink-0 p-px" style={{ background: colour(frame.scrollbar.track) }}>
              <div className="h-2/5 rounded-full" style={{ background: colour(frame.scrollbar.thumb) }} />
            </div>
          )}
        </div>
      </div>
      <figcaption className="mt-1.5 text-center text-[11px] text-muted-foreground">{t("previewWidth", { width })}</figcaption>
    </figure>
  );
}

/** Placeholder text in the colour of the scheme around it; `mark` shows the first line as selected. */
function Lines({ widths, mark, className }: { widths: string[]; mark?: string; className?: string }) {
  return (
    <div className={className ?? "space-y-1.5"} aria-hidden="true">
      {widths.map((width, i) => (
        <span key={i} className={cn("block rounded-full", i ? "h-1 opacity-35" : "h-1.5", !i && !mark && "opacity-80")} style={{ width, background: (!i && mark) || "currentColor" }} />
      ))}
    </div>
  );
}

function scaledShadow(theme: Theme, s: Shadow, share: (px: number) => string): string | undefined {
  const { token, mix } = normalizeRef(s.color);
  const base = parseColor(theme.palette.find((p) => p.id === token)?.value ?? "");
  if (!base) return undefined;
  return `${s.inset ? "inset " : ""}${[s.x, s.y, s.blur, s.spread].map(share).join(" ")} ${formatOklch(applyMix(base, mix))}`;
}

export function FramePage({ theme, update, mode }: { theme: Theme; update: (fn: (t: Theme) => Theme, key?: string) => void; mode: Mode }) {
  const t = useTranslations("studio.theme.frame");
  const { frame } = theme;
  const set = (patch: Partial<Frame>, key?: string) => update((th) => ({ ...th, frame: { ...th.frame, ...patch } }), key);
  const length = (name: "gutter" | "gap" | "radius" | "viewportRadius", scale: Scale) => ({
    theme,
    scale,
    label: t(name),
    value: frame[name] as Responsive<Length>,
    onChange: (v: Responsive<Length>) => set({ [name]: v }, `frame:${name}`),
  });
  const first = theme.palette[0]!.id;
  const last = theme.palette.at(-1)!.id;

  return (
    <div>
      <Group title={t("layoutTitle")} description={t("layoutDescription")}>
        <FrameMiniature theme={theme} mode={mode} />
        <ToggleGroup type="single" variant="outline" size="sm" value={frame.mode} onValueChange={(v) => v && set({ mode: v as Frame["mode"] })} className="w-full" aria-label={t("layoutTitle")}>
          <ToggleGroupItem value="bands" className="flex-1 text-xs">{t("modes.bands")}</ToggleGroupItem>
          <ToggleGroupItem value="cards" className="flex-1 text-xs">{t("modes.cards")}</ToggleGroupItem>
        </ToggleGroup>
        <Field label={t("canvasScheme")} hint={t("canvasSchemeHint")}>
          <NamedSelect label={t("canvasScheme")} value={frame.canvasScheme} none={t("defaultScheme")} items={theme.schemes} onChange={(canvasScheme) => set({ canvasScheme })} />
        </Field>
        <Field label={t("canvasSurface")} hint={t("canvasSurfaceHint")}>
          <NamedSelect label={t("canvasSurface")} value={frame.canvasSurface} none={t("noSurface")} items={theme.surfaces.presets} onChange={(canvasSurface) => set({ canvasSurface })} />
        </Field>
      </Group>
      <Group title={t("cardsTitle")} description={t(frame.mode === "cards" ? "cardsDescription" : "cardsInBands")}>
        <LengthField {...length("gutter", "gap")} hint={t("gutterHint")} />
        <LengthField {...length("gap", "gap")} />
        <LengthField {...length("radius", "radius")} />
        <Field label={t("shadow")}>
          <NamedSelect label={t("shadow")} value={frame.shadow} none={t("none")} items={theme.shape.shadows} onChange={(shadow) => set({ shadow })} />
        </Field>
      </Group>
      <Group title={t("browserTitle")} description={t("browserDescription")}>
        <Field label={t("viewportColor")} hint={t("viewportColorHint")}>
          <TokenSelect theme={theme} value={frame.viewportColor || undefined} auto={t("browserDefault")} onChange={(token) => set({ viewportColor: token ?? "" })} ariaLabel={t("viewportColor")} />
        </Field>
        <LengthField {...length("viewportRadius", "radius")} hint={t("viewportRadiusHint")} />
        <ColourPair
          theme={theme}
          label={t("selection")}
          hint={t("selectionHint")}
          value={frame.selection}
          start={{ background: last, text: first }}
          names={{ background: t("background"), text: t("text") }}
          onChange={(selection) => set({ selection })}
        />
        <ColourPair
          theme={theme}
          label={t("scrollbar")}
          hint={t("scrollbarHint")}
          value={frame.scrollbar}
          start={{ thumb: last, track: first }}
          names={{ thumb: t("thumb"), track: t("track") }}
          onChange={(scrollbar) => set({ scrollbar })}
        />
        <Field label={t("toast")} hint={t("toastHint")}>
          <Select value={frame.toast} onValueChange={(v) => set({ toast: v as Frame["toast"] })}>
            <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label={t("toast")}><SelectValue /></SelectTrigger>
            <SelectContent position="popper">
              {(["bottom-center", "bottom-start", "top-center"] as const).map((v) => <SelectItem key={v} value={v} className="text-xs">{t(`toasts.${v}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
      </Group>
    </div>
  );
}
