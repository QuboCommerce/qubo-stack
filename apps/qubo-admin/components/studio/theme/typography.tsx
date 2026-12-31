"use client";

import { fontRoles, typeStepPx, type Font, type FontRole, type Mode, type Theme } from "@qubo/stylekit";
import type { LibraryFont } from "@qubo/storage/fonts";
import { cn } from "@qubo/shared/utils";
import { ChevronDown, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { catalogFont, fontCatalog, ratioKey, scaleRatios } from "@/lib/font-catalog";
import { Field, Group, SliderField, uniqueSlug } from "./controls";
import { useWeightName } from "./use-labels";
import { ThemeScope } from "./preview";
import { TextShadows } from "./type-shadows";
import { FixedSteps } from "./type-steps";

const ALL_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

/** Weights uploaded files draw; a variable file ("200 900") covers its whole range. */
const fileWeights = (files: { weight: string | number }[]) =>
  ALL_WEIGHTS.filter((w) =>
    files.some((f) => {
      const [from, to = from] = String(f.weight).split(" ").map(Number) as [number, number?];
      return w >= from && w <= to!;
    }),
  );

function weightsOf(font: Font | undefined): number[] {
  if (font?.source === "asset") return fileWeights(font.files);
  return font?.weights ?? (font && catalogFont(font.family)?.weights) ?? ALL_WEIGHTS;
}

export function TypographyPage({ theme, update, mode, site }: { theme: Theme; update: (fn: (t: Theme) => Theme, key?: string) => void; mode: Mode; site: string }) {
  const t = useTranslations("studio.theme.typography");
  const weightName = useWeightName();
  const [open, setOpen] = useState<FontRole | null>(null);
  const ts = theme.typeset;

  const setRole = (role: FontRole, patch: Partial<Theme["typeset"]["roles"][FontRole]>, key?: string) =>
    update((th) => ({ ...th, typeset: { ...th.typeset, roles: { ...th.typeset.roles, [role]: { ...th.typeset.roles[role], ...patch } } } }), key);
  const setScale = (patch: Partial<Theme["typeset"]["scale"]>, key?: string) =>
    update((th) => ({ ...th, typeset: { ...th.typeset, scale: { ...th.typeset.scale, ...patch } } }), key);

  const addFont = (family: string) => {
    const existing = ts.fonts.find((f) => f.family.toLowerCase() === family.toLowerCase());
    if (existing) return existing.id;
    const cat = catalogFont(family);
    const font: Font = {
      id: uniqueSlug(family, ts.fonts.map((f) => f.id)),
      family: cat?.family ?? family,
      fallback: cat?.fallback ?? "system-ui, sans-serif",
      source: "google",
      files: [],
      ...(cat?.weights ? { weights: [...cat.weights] } : {}),
    };
    update((th) => ({ ...th, typeset: { ...th.typeset, fonts: [...th.typeset.fonts, font] } }));
    return font.id;
  };

  /** Uploaded files join the family of the same name, and replace a Google font of that name. */
  const addUploaded = (uploads: LibraryFont[]) =>
    update((th) => {
      const fonts = [...th.typeset.fonts];
      for (const u of uploads) {
        const i = fonts.findIndex((f) => f.family.toLowerCase() === u.family.toLowerCase());
        const old = fonts[i];
        const kept = old?.source === "asset" ? old.files.filter((f) => !u.files.some((n) => String(n.weight) === String(f.weight) && n.style === f.style)) : [];
        const files = [...kept, ...u.files].sort((a, b) => parseInt(String(a.weight)) - parseInt(String(b.weight)) || b.style.localeCompare(a.style));
        const weights = fileWeights(files);
        const font: Font = { id: old?.id ?? uniqueSlug(u.family, fonts.map((f) => f.id)), family: old?.family ?? u.family, fallback: old?.fallback ?? u.fallback, source: "asset", files, ...(weights.length ? { weights } : {}) };
        if (old) fonts[i] = font;
        else fonts.push(font);
      }
      return { ...th, typeset: { ...th.typeset, fonts } };
    });
  const removeFile = (fontId: string, src: string) =>
    update((th) => ({
      ...th,
      typeset: {
        ...th.typeset,
        fonts: th.typeset.fonts.map((f) => {
          if (f.id !== fontId) return f;
          const files = f.files.filter((x) => x.src !== src);
          const weights = fileWeights(files);
          return { ...f, files, weights: weights.length ? weights : undefined };
        }),
      },
    }));

  const usage = (fontId: string) => fontRoles.filter((r) => ts.roles[r].font === fontId);
  const s = ts.scale;
  const steps = [6, 5, 4, 3, 2, 1, 0, -1, -2] as const;

  return (
    <div>
      <Group
        title={t("fontsTitle")}
        description={t("fontsDescription")}
        action={<AddFont site={site} onPick={addFont} onPickUploaded={(f) => addUploaded([f])} />}
      >
        <ul className="-mx-1 space-y-1">
          {ts.fonts.map((f) => {
            const used = usage(f.id);
            return (
              <li key={f.id} className="rounded-lg px-1 py-1.5">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-lg" style={{ fontFamily: `"${f.family}", ${f.fallback}` }}>
                    Aa
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium" style={{ fontFamily: `"${f.family}", ${f.fallback}` }}>{f.family}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {f.source === "google" ? "Google Fonts" : f.source === "asset" ? t("sourceUploaded") : t("sourceSystem")}
                      {used.length ? ` · ${used.map((r) => t(`roles.${r}.label`)).join(", ")}` : ` · ${t("unused")}`}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground"
                    disabled={used.length > 0 || ts.fonts.length <= 1}
                    title={used.length ? t("usedByStyle") : t("removeFont")}
                    aria-label={t("removeFamily", { family: f.family })}
                    onClick={() => update((th) => ({ ...th, typeset: { ...th.typeset, fonts: th.typeset.fonts.filter((x) => x.id !== f.id) } }))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
                {f.source === "asset" && (
                  <ul className="mt-1 ml-13 flex flex-wrap gap-1">
                    {f.files.map((file) => {
                      const [from, to] = String(file.weight).split(" ");
                      const name = `${to ? `${from}-${to}` : `${from} ${weightName(Number(from))}`.trim()}${file.style === "italic" ? ` ${t("italic").toLowerCase()}` : ""}`;
                      return (
                        <li key={file.src} className="flex items-center gap-1 rounded bg-muted py-0.5 pr-0.5 pl-1.5 text-[11px]">
                          <span style={{ fontFamily: `"${f.family}", ${f.fallback}`, fontWeight: Number(from), fontStyle: file.style }}>{name}</span>
                          {f.files.length > 1 && (
                            <button type="button" className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground" aria-label={t("removeFile", { name, family: f.family })} onClick={() => removeFile(f.id, file.src)}>
                              <X className="size-3" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        <UploadFonts site={site} onUploaded={addUploaded} />
      </Group>

      <Group title={t("stylesTitle")} description={t("stylesDescription")}>
        <ul className="-mx-2 space-y-1">
          {fontRoles.map((role) => {
            const r = ts.roles[role];
            const font = ts.fonts.find((f) => f.id === r.font);
            const weights = weightsOf(font);
            const isOpen = open === role;
            return (
              <li key={role} className={cn("rounded-lg transition-colors", isOpen ? "bg-muted/60 ring-1 ring-border" : "hover:bg-muted/50")}>
                <button type="button" className="flex w-full items-center gap-2 px-2 pt-2 pb-1 text-left" onClick={() => setOpen(isOpen ? null : role)} aria-expanded={isOpen}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      {t(`roles.${role}.label`)} · {font?.family ?? "?"} {r.weight}{r.style === "italic" && ` ${t("italic").toLowerCase()}`}
                    </span>
                  </span>
                  <ChevronDown className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                </button>
                <ThemeScope theme={theme} mode={mode} className="mx-2 mb-2 overflow-hidden rounded-md px-2.5 py-2">
                  <p className={`qb-font-${role} truncate`} style={{ fontSize: role === "display" ? 30 : role === "heading" ? 21 : 14, color: role === "heading" || role === "display" ? "var(--qb-heading)" : undefined }}>
                    {t(`roles.${role}.sample`)}
                  </p>
                </ThemeScope>
                {isOpen && (
                  <div className="space-y-3.5 px-2 pt-1 pb-3">
                    <p className="text-xs text-muted-foreground">{t(`roles.${role}.hint`)}</p>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <Field label={t("font")}>
                        <Select value={r.font} onValueChange={(v) => setRole(role, { font: v })}>
                          <SelectTrigger size="sm" className="h-8 w-full text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {ts.fonts.map((f) => (
                              <SelectItem key={f.id} value={f.id} className="text-xs"><span style={{ fontFamily: `"${f.family}", ${f.fallback}` }}>{f.family}</span></SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field label={t("weight")}>
                        <Select value={String(r.weight)} onValueChange={(v) => setRole(role, { weight: Number(v) })}>
                          <SelectTrigger size="sm" className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Array.from(new Set([...weights, r.weight])).sort((a, b) => a - b).map((w) => (
                              <SelectItem key={w} value={String(w)} className="text-xs">{w} · {weightName(w)}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>
                    <SliderField label={t("lineHeight")} value={r.lineHeight} min={0.8} max={2.2} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => setRole(role, { lineHeight: v }, `lh:${role}`)} />
                    <SliderField label={t("letterSpacing")} value={r.tracking} min={-0.08} max={0.2} step={0.01} format={(v) => `${v > 0 ? "+" : ""}${v.toFixed(2)}em`} onChange={(v) => setRole(role, { tracking: v }, `tr:${role}`)} />
                    <Field label={t("letterStyle")}>
                      <Select value={r.style ?? "inherit"} onValueChange={(v) => setRole(role, { style: v === "inherit" ? undefined : (v as "normal" | "italic") })}>
                        <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label={t("letterStyle")}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="inherit" className="text-xs">{t("styleAuto")}</SelectItem>
                          <SelectItem value="normal" className="text-xs">{t("upright")}</SelectItem>
                          <SelectItem value="italic" className="text-xs">{t("italic")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label={t("allCaps")} inline>
                      <Switch checked={r.uppercase} onCheckedChange={(uppercase) => setRole(role, { uppercase })} aria-label={t("allCaps")} />
                    </Field>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Group>

      <Group title={t("scaleTitle")} description={s.mode === "steps" ? t("scaleStepsDescription") : t("scaleDescription")}>
        <ToggleGroup type="single" value={s.mode} onValueChange={(v) => v && setScale({ mode: v as typeof s.mode })} variant="outline" size="sm" className="w-full" aria-label={t("scaleMode")}>
          {(["fluid", "steps"] as const).map((m) => (
            <ToggleGroupItem key={m} value={m} className="flex-1 text-xs">{t(`scaleModes.${m}`)}</ToggleGroupItem>
          ))}
        </ToggleGroup>
        {s.mode === "steps" && <FixedSteps scale={s} steps={steps} onChange={(next) => setScale({ steps: next })} />}
        <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
          <SliderField label={t("basePhone")} value={s.baseMin} min={12} max={22} step={1} format={(v) => `${v}px`} onChange={(v) => setScale({ baseMin: v }, "bmin")} />
          <SliderField label={t("baseDesktop")} value={s.baseMax} min={12} max={24} step={1} format={(v) => `${v}px`} onChange={(v) => setScale({ baseMax: v }, "bmax")} />
          <Field label={t("ratioPhone")}>
            <RatioSelect value={s.ratioMin} onChange={(v) => setScale({ ratioMin: v })} />
          </Field>
          <Field label={t("ratioDesktop")}>
            <RatioSelect value={s.ratioMax} onChange={(v) => setScale({ ratioMax: v })} />
          </Field>
        </div>
        <ThemeScope theme={theme} mode={mode} className="overflow-hidden rounded-lg ring-1 ring-border">
          <ol className="divide-y" style={{ borderColor: "var(--qb-border)" }}>
            {steps.map((step) => {
              const [lo, hi] = [typeStepPx(s, step, 0), typeStepPx(s, step, 1536)].map(Math.round) as [number, number];
              return (
                <li key={step} className="flex items-baseline gap-2 px-2.5 py-1.5" style={{ borderColor: "var(--qb-border)" }}>
                  <span className="w-6 shrink-0 font-mono text-[10px] opacity-60">{step}</span>
                  <span className={cn("min-w-0 flex-1 truncate", step >= 3 ? "qb-font-heading" : "qb-font-body")} style={{ fontSize: Math.min(hi, 40), lineHeight: 1.1 }}>
                    Aa
                  </span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-70">
                    {lo}→{hi}px
                  </span>
                </li>
              );
            })}
          </ol>
        </ThemeScope>
      </Group>

      <TextShadows theme={theme} update={update} mode={mode} />
    </div>
  );
}

function RatioSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const t = useTranslations("studio.theme.typography");
  const known = scaleRatios.some((r) => Math.abs(r.value - value) < 0.005);
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger size="sm" className="h-8 w-full text-xs"><SelectValue>{ratioKey(value) ? t(`ratios.${ratioKey(value)!}`) : `×${value}`}</SelectValue></SelectTrigger>
      <SelectContent>
        {!known && <SelectItem value={String(value)} className="text-xs">×{value}</SelectItem>}
        {scaleRatios.map((r) => (
          <SelectItem key={r.value} value={String(r.value)} className="text-xs">
            {t(`ratios.${r.key}`)} <span className="text-muted-foreground">×{r.value}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Sends font files to the organisation's library and hands back the families they belong to. */
function UploadFonts({ site, onUploaded }: { site: string; onUploaded: (fonts: LibraryFont[]) => void }) {
  const t = useTranslations("studio.theme.typography");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const send = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setErrors([]);
    try {
      const body = new FormData();
      body.set("site", site);
      for (const f of files) body.append("files", f);
      const res = await fetch("/api/fonts", { method: "POST", body });
      const json = (await res.json().catch(() => null)) as { fonts?: LibraryFont[]; errors?: string[]; error?: string } | null;
      if (json?.fonts?.length) onUploaded(json.fonts);
      setErrors(json ? [...(json.errors ?? []), ...(json.error ? [json.error] : [])] : [t("uploadFailed")]);
    } catch {
      setErrors([t("uploadFailed")]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void send([...e.dataTransfer.files]);
      }}
    >
      <input
        ref={input}
        type="file"
        multiple
        accept=".woff2,.woff,.ttf,.otf"
        className="hidden"
        aria-label={t("upload")}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void send(files);
        }}
      />
      <Button variant="outline" size="sm" className="h-8 w-full gap-1.5 border-dashed text-xs" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />} {busy ? t("uploading") : t("upload")}
      </Button>
      <p className="mt-1.5 text-xs text-muted-foreground">{t("uploadHint")}</p>
      {errors.map((e) => <p key={e} role="alert" className="mt-1 text-xs text-destructive">{e}</p>)}
    </div>
  );
}

function AddFont({ site, onPick, onPickUploaded }: { site: string; onPick: (family: string) => void; onPickUploaded: (font: LibraryFont) => void }) {
  const t = useTranslations("studio.theme.typography");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [library, setLibrary] = useState<LibraryFont[]>([]);
  useEffect(() => {
    if (!open) return;
    fetch(`/api/fonts?site=${encodeURIComponent(site)}`)
      .then((r) => (r.ok ? r.json() : { fonts: [] }))
      .then((j: { fonts: LibraryFont[] }) => setLibrary(j.fonts))
      .catch(() => {});
  }, [open, site]);
  const categories = Array.from(new Set(fontCatalog.map((f) => f.category)));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="-mr-2 -mt-1 h-7 gap-1 px-2 text-xs"><Plus className="size-3.5" /> {t("add")}</Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <Command>
          <CommandInput placeholder={t("searchFonts")} value={query} onValueChange={setQuery} />
          <CommandList className="max-h-72">
            <CommandEmpty className="p-2">
              {query.trim() ? (
                <button
                  type="button"
                  className="w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                  onClick={() => {
                    onPick(query.trim());
                    setOpen(false);
                  }}
                >
                  {t("useFont", { name: query.trim() })}
                </button>
              ) : (
                <span className="text-xs text-muted-foreground">{t("noFonts")}</span>
              )}
            </CommandEmpty>
            {library.length > 0 && (
              <CommandGroup heading={t("sourceUploaded")}>
                {library.map((f) => (
                  <CommandItem
                    key={f.family}
                    value={`${f.family} uploaded`}
                    onSelect={() => {
                      onPickUploaded(f);
                      setOpen(false);
                    }}
                  >
                    {f.family}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {categories.map((c) => (
              <CommandGroup key={c} heading={t(`categories.${c}`)}>
                {fontCatalog
                  .filter((f) => f.category === c)
                  .map((f) => (
                    <CommandItem
                      key={f.family}
                      value={f.family}
                      onSelect={() => {
                        onPick(f.family);
                        setOpen(false);
                      }}
                    >
                      {f.family}
                    </CommandItem>
                  ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
