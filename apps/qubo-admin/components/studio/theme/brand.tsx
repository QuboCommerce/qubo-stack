"use client";

import { GlyphSchema, type BrandAsset, type Glyph, type Mode, type Theme } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { ImagePlus, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { QuickPick } from "@/components/media/quick-pick";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Group, SliderField, uniqueSlug } from "./controls";
import type { ThemeUpdate } from "./design-controls";
import { ThemeScope } from "./preview";

type Slot = "logo" | "logoInverse" | "mark" | "favicon" | "ogImage";

const slots: { id: Slot; dark?: boolean; wide?: boolean; square?: boolean }[] = [
  { id: "logo" },
  { id: "logoInverse", dark: true },
  { id: "mark", square: true },
  { id: "favicon", square: true },
  { id: "ogImage", wide: true },
];

export function BrandPage({ theme, update, site, mode }: { theme: Theme; update: ThemeUpdate; site: { slug: string; id: string }; mode: Mode }) {
  const t = useTranslations("studio.theme.brand");
  const brand = theme.brand;
  const [picking, setPicking] = useState<Slot | null>(null);
  const setBrand = (patch: Partial<Theme["brand"]>, key?: string) => update((th) => ({ ...th, brand: { ...th.brand, ...patch } }), key);
  const label = picking ? t(`slots.${picking}.label`) : undefined;

  return (
    <div>
      <Group title={t("identity")} description={t("identityDescription")}>
        <div className="grid grid-cols-2 gap-2">
          {slots.map((s) => (
            <AssetTile
              key={s.id}
              slot={s}
              value={brand[s.id]}
              theme={theme}
              mode={mode}
              onPick={() => setPicking(s.id)}
              onClear={() => setBrand({ [s.id]: null })}
              onAlt={(alt) => brand[s.id] && setBrand({ [s.id]: { ...brand[s.id]!, alt } }, `alt-${s.id}`)}
            />
          ))}
        </div>
      </Group>

      <Glyphs theme={theme} mode={mode} value={brand.glyphs} onChange={(glyphs, key) => setBrand({ glyphs }, key)} />

      <Group title={t("voice")} description={t("voiceDescription")}>
        <div className="space-y-1.5">
          <label htmlFor="brand-tone" className="text-[13px] font-medium">{t("tone")}</label>
          <Textarea
            id="brand-tone"
            value={brand.voice.tone}
            onChange={(e) => setBrand({ voice: { ...brand.voice, tone: e.target.value } }, "tone")}
            placeholder={t("tonePlaceholder")}
            className="min-h-20 text-[13px]"
          />
        </div>
        <AvoidList value={brand.voice.avoid} onChange={(avoid) => setBrand({ voice: { ...brand.voice, avoid } })} />
      </Group>

      <QuickPick
        open={!!picking}
        onOpenChange={(o) => !o && setPicking(null)}
        site={site.slug}
        siteId={site.id}
        kind="image"
        lens="design"
        title={label ?? t("title")}
        onPick={([item]) => {
          if (!item || !picking) return;
          const asset: BrandAsset = {
            assetId: item.id,
            url: item.url,
            alt: item.alt || theme.name,
            ...(item.width && item.height ? { width: item.width, height: item.height } : {}),
          };
          setBrand({ [picking]: asset });
          setPicking(null);
        }}
      />
    </div>
  );
}

function AssetTile({
  slot,
  value,
  theme,
  mode,
  onPick,
  onClear,
  onAlt,
}: {
  slot: (typeof slots)[number];
  value: BrandAsset | null;
  theme: Theme;
  mode: Mode;
  onPick: () => void;
  onClear: () => void;
  onAlt: (alt: string) => void;
}) {
  const t = useTranslations("studio.theme.brand");
  const fallback = slot.id === "logoInverse" ? theme.brand.logo : null;
  const shown = value?.url ? value : fallback?.url ? fallback : null;
  return (
    <div className={cn("space-y-1.5", slot.wide && "col-span-2")}>
      <ThemeScope theme={theme} mode={slot.dark ? "dark" : mode} className="rounded-lg">
        <div
          className={cn(
            "group relative overflow-hidden rounded-lg ring-1 ring-border",
            slot.wide ? "aspect-[1200/630]" : "aspect-[4/3]",
          )}
          style={{ background: slot.dark ? "oklch(0.2 0.01 260)" : "var(--qb-background)" }}
        >
          {shown?.url ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={shown.url}
                alt={shown.alt}
                className={cn("size-full", slot.wide ? "object-cover" : "object-contain p-4", !value?.url && "opacity-50")}
              />
              <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                <Button type="button" size="icon" variant="secondary" className="size-7" onClick={onPick} aria-label={t("replace", { label: t(`slots.${slot.id}.label`) })}>
                  <RefreshCw className="size-3.5" />
                </Button>
                {value?.url && (
                  <Button type="button" size="icon" variant="secondary" className="size-7" onClick={onClear} aria-label={t("remove", { label: t(`slots.${slot.id}.label`) })}>
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={onPick}
              className={cn(
                "flex size-full flex-col items-center justify-center gap-1 text-xs transition-colors",
                slot.dark ? "text-white/60 hover:text-white" : "text-muted-foreground hover:bg-muted/50",
              )}
            >
              <ImagePlus className="size-5" />
              {t("choose")}
            </button>
          )}
        </div>
      </ThemeScope>
      <div className="px-0.5">
        <p className="text-[12px] font-medium leading-tight">{t(`slots.${slot.id}.label`)}</p>
        <p className="text-[11px] leading-snug text-muted-foreground">{value?.url || !fallback?.url ? t(`slots.${slot.id}.hint`) : t("usingLogo")}</p>
      </div>
      {value?.url && slot.wide && (
        <Input value={value.alt} onChange={(e) => onAlt(e.target.value)} placeholder={t("describeImage")} className="h-8 text-xs" aria-label={t("altText", { label: t(`slots.${slot.id}.label`) })} />
      )}
    </div>
  );
}

function AvoidList({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const t = useTranslations("studio.theme.brand");
  const [draft, setDraft] = useState("");
  const add = () => {
    const words = draft.split(",").map((w) => w.trim()).filter(Boolean);
    if (!words.length) return;
    onChange(Array.from(new Set([...value, ...words])));
    setDraft("");
  };
  return (
    <div className="space-y-1.5">
      <label htmlFor="brand-avoid" className="text-[13px] font-medium">{t("avoid")}</label>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {value.map((w) => (
            <li key={w} className="flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-2 text-xs">
              {w}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== w))} className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground" aria-label={t("removeWord", { word: w })}>
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id="brand-avoid"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
        placeholder={t("avoidPlaceholder")}
        className="h-8 text-xs"
      />
    </div>
  );
}

/** Reads path data from pasted SVG markup or from one `d` per line. Nothing else is kept. */
export function parseGlyphSource(src: string): { viewBox?: string; paths: string[] } {
  if (/<svg|<path/i.test(src)) {
    const viewBox = /viewBox\s*=\s*["']([^"']+)["']/i.exec(src)?.[1]?.trim().replace(/\s*,\s*|\s+/g, " ");
    const paths = Array.from(src.matchAll(/<path\b[^>]*?\sd\s*=\s*["']([^"']+)["']/gi), (m) => m[1]!.trim());
    return { viewBox, paths };
  }
  return { paths: src.split("\n").map((l) => l.trim()).filter(Boolean) };
}

function GlyphSvg({ glyph, className }: { glyph: Pick<Glyph, "viewBox" | "paths" | "style" | "strokeWidth">; className?: string }) {
  const stroke = glyph.style === "stroke";
  return (
    <svg viewBox={glyph.viewBox} className={className} aria-hidden="true" fill={stroke ? "none" : "currentColor"} stroke={stroke ? "currentColor" : "none"} strokeWidth={glyph.strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {glyph.paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

function Glyphs({ theme, mode, value, onChange }: { theme: Theme; mode: Mode; value: Glyph[]; onChange: (v: Glyph[], key?: string) => void }) {
  const t = useTranslations("studio.theme.brand.glyphs");
  const [open, setOpen] = useState<string | null>(null);
  const current = value.find((g) => g.id === open);
  const set = (g: Glyph, key?: string) => onChange(value.map((x) => (x.id === g.id ? g : x)), key);
  return (
    <Group
      title={t("title")}
      description={t("description")}
      action={
        <Button
          size="sm"
          variant="ghost"
          className="h-7 gap-1 text-xs"
          onClick={() => {
            const id = uniqueSlug("glyph", value.map((g) => g.id));
            onChange([...value, GlyphSchema.parse({ id, name: t("new"), paths: ["M12 4v16", "M4 12h16"] })]);
            setOpen(id);
          }}
        >
          <Plus className="size-3.5" /> {t("add")}
        </Button>
      }
    >
      {value.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("empty")}</p>
      ) : (
        <ThemeScope theme={theme} mode={mode}>
          <ul className="grid grid-cols-4 gap-1.5">
            {value.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => setOpen(open === g.id ? null : g.id)}
                  title={g.name}
                  aria-pressed={open === g.id}
                  className={cn("flex aspect-square w-full items-center justify-center rounded-md ring-1 ring-border transition-colors hover:ring-foreground/40", open === g.id && "ring-2 ring-primary")}
                  style={{ background: "var(--qb-background)", color: "var(--qb-heading)" }}
                >
                  <GlyphSvg glyph={g} className="size-7" />
                </button>
              </li>
            ))}
          </ul>
        </ThemeScope>
      )}
      {current && <GlyphEditor key={current.id} glyph={current} onChange={set} onDelete={() => { onChange(value.filter((g) => g.id !== current.id)); setOpen(null); }} />}
    </Group>
  );
}

function GlyphEditor({ glyph, onChange, onDelete }: { glyph: Glyph; onChange: (g: Glyph, key?: string) => void; onDelete: () => void }) {
  const t = useTranslations("studio.theme.brand.glyphs");
  const [source, setSource] = useState(glyph.paths.join("\n"));
  const [error, setError] = useState(false);
  const apply = (src: string) => {
    setSource(src);
    const { viewBox, paths } = parseGlyphSource(src);
    const next = GlyphSchema.safeParse({ ...glyph, ...(viewBox ? { viewBox } : {}), paths });
    setError(!next.success);
    if (next.success) onChange(next.data, `glyph-${glyph.id}-paths`);
  };
  return (
    <div className="mt-3 space-y-3 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <Input value={glyph.name} onChange={(e) => onChange({ ...glyph, name: e.target.value || glyph.name }, `glyph-${glyph.id}-name`)} className="h-8 flex-1 text-xs" aria-label={t("name")} />
        <Button size="icon" variant="ghost" className="size-8 text-muted-foreground" onClick={onDelete} aria-label={t("remove")}>
          <Trash2 className="size-3.5" />
        </Button>
      </div>
      <p className="font-mono text-[11px] text-muted-foreground">glyph:{glyph.id}</p>
      <ToggleGroup type="single" variant="outline" size="sm" value={glyph.style} onValueChange={(v) => v && onChange({ ...glyph, style: v as Glyph["style"] })} className="w-full">
        <ToggleGroupItem value="stroke" className="flex-1 text-xs">{t("stroke")}</ToggleGroupItem>
        <ToggleGroupItem value="fill" className="flex-1 text-xs">{t("fill")}</ToggleGroupItem>
      </ToggleGroup>
      {glyph.style === "stroke" && (
        <SliderField label={t("weight")} value={glyph.strokeWidth} min={0.25} max={4} step={0.25} format={(v) => v.toFixed(2)} onChange={(strokeWidth) => onChange({ ...glyph, strokeWidth }, `glyph-${glyph.id}-weight`)} />
      )}
      <div className="space-y-1.5">
        <label htmlFor={`glyph-${glyph.id}`} className="text-[13px] font-medium">{t("paths")}</label>
        <Textarea
          id={`glyph-${glyph.id}`}
          value={source}
          onChange={(e) => apply(e.target.value)}
          spellCheck={false}
          className={cn("min-h-24 font-mono text-[11px]", error && "border-destructive")}
        />
        <p className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error ? t("invalid") : t("pathsHint", { viewBox: glyph.viewBox })}</p>
      </div>
    </div>
  );
}
