"use client";

import { anchorPoints, iconNames, IconGlyph, type AnyFieldDef, type LengthValue } from "@qubo/blocks";
import { breakpoints, buttonEmphases, fontRoles } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext, useState } from "react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DecorField, PresetField } from "../design-fields";
import { useCanvasBreakpoint } from "../breakpoint-steps";
import { LengthControl } from "../length-control";
import { BreaksField } from "../line-composer";
import { LinkField } from "../link-field";
import { MediaField } from "../media-field";
import { DurationField, EasingField } from "../theme/design-controls";
import { CanvasTheme, CssField } from "../tune-field";
import { useDraft, usePanelSite } from "./context";
import type { RowIds } from "./field-row";

type ControlProps = { def: AnyFieldDef; path: string; value: unknown; onChange: (v: unknown) => void; readOnly: boolean; ids: RowIds };
type Option = { value: string; label: string };

const NONE = "__none";
/** Letters that still fit next to a field name at the narrowest panel width. */
const SEGMENTED_LETTERS = 20;

/** Whether the field's name goes above its control. */
export const isWide = (def: AnyFieldDef) => ["text", "richtext", "media", "link", "decor", "breaks", "css", "duration", "slot", "list", "tune"].includes(def.kind) || (def.kind === "text" && def.multiline);

function Choice({ options, value, onChange, readOnly, ids, segmented }: { options: Option[]; value: string; onChange: (v: string) => void; readOnly: boolean; ids: RowIds; segmented?: boolean }) {
  const t = useTranslations("studio.designFields");
  if (segmented && options.reduce((n, o) => n + o.label.length + 2, 0) <= SEGMENTED_LETTERS)
    return (
      <ToggleGroup type="single" variant="outline" size="sm" className="w-full" aria-labelledby={ids.label} value={value} disabled={readOnly} onValueChange={(v) => v && onChange(v)}>
        {options.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} className="h-8 min-w-0 flex-1 px-1.5 text-xs">{o.label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
    );
  const missing = !options.some((o) => o.value === value);
  return (
    <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)} disabled={readOnly}>
      <SelectTrigger id={ids.control} size="sm" className="h-8 w-full text-xs" aria-labelledby={ids.label}><SelectValue /></SelectTrigger>
      <SelectContent position="popper" className="max-h-80">
        {missing && <SelectItem value={value || NONE} className="text-xs text-destructive">{value ? t("missing", { value }) : ""}</SelectItem>}
        {options.map((o) => <SelectItem key={o.value || NONE} value={o.value || NONE} className="text-xs">{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function NumberControl({ def, value, onChange, readOnly, ids }: { def: Extract<AnyFieldDef, { kind: "number" }>; value: unknown; onChange: (v: unknown) => void; readOnly: boolean; ids: RowIds }) {
  const [draft, setDraft] = useState<string | null>(null);
  const min = def.min ?? -Infinity;
  const max = def.max ?? Infinity;
  return (
    <span className="flex items-center gap-1.5">
      <Input
        id={ids.control}
        type="number"
        className="h-8 text-xs tabular-nums md:text-xs"
        disabled={readOnly}
        min={def.min}
        max={def.max}
        step={def.step}
        value={draft ?? (typeof value === "number" ? String(value) : "")}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => {
          const n = Number(draft);
          if (draft !== null && draft !== "" && Number.isFinite(n) && (n < min || n > max)) onChange(Math.min(max, Math.max(min, n)));
          setDraft(null);
        }}
      />
      {def.unit && <span className="shrink-0 text-[11px] text-muted-foreground">{def.unit}</span>}
    </span>
  );
}

function TextControl({ def, value, onChange, readOnly, ids }: { def: Extract<AnyFieldDef, { kind: "text" | "anchorId" }>; value: unknown; onChange: (v: unknown) => void; readOnly: boolean; ids: RowIds }) {
  const [draft, setDraft] = useDraft(typeof value === "string" ? value : "", onChange);
  const common = { id: ids.control, value: draft, disabled: readOnly, placeholder: def.meta.placeholder };
  return def.kind === "text" && def.multiline ? (
    <Textarea {...common} rows={2} className="min-h-14 py-1.5 text-xs md:text-xs" onChange={(e) => setDraft(e.target.value)} />
  ) : (
    <Input {...common} className="h-8 text-xs md:text-xs" onChange={(e) => setDraft(e.target.value)} />
  );
}

function IconControl({ value, onChange, readOnly, ids }: { value: string; onChange: (v: string) => void; readOnly: boolean; ids: RowIds }) {
  const t = useTranslations("studio.panel");
  const theme = useContext(CanvasTheme);
  const [open, setOpen] = useState(false);
  const glyphs = (theme?.brand.glyphs ?? []).map((g) => ({ value: `glyph:${g.id}`, label: g.name }));
  const options = [{ value: "", label: t("noIcon") }, ...glyphs, ...iconNames.map((n) => ({ value: n, label: n }))];
  const current = options.find((o) => o.value === value);
  // Brand glyphs are drawn from the canvas's own sprite, which the panel does not have.
  const drawn = (v: string) => (v && !v.startsWith("glyph:") ? <IconGlyph name={v} size={14} /> : <span className="size-3.5" />);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button id={ids.control} type="button" disabled={readOnly} aria-labelledby={ids.label} className="flex h-8 w-full items-center gap-2 rounded-md border border-input px-3 text-left text-xs shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50">
          {value && drawn(value)}
          <span className="min-w-0 flex-1 truncate">{current?.label ?? value}</span>
          <ChevronsUpDown className="size-3.5 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-0">
        <Command>
          <CommandInput placeholder={t("searchIcons")} />
          <CommandList>
            <CommandEmpty>{t("noResults")}</CommandEmpty>
            {options.map((o) => (
              <CommandItem
                key={o.value}
                value={`${o.label} ${o.value}`}
                className="text-xs"
                onSelect={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                {drawn(o.value)} {o.label}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The control of a single value. Groups, lists, slots and per-width values are laid out by `PanelRow`. */
export function Control({ def, path, value, onChange, readOnly, ids }: ControlProps) {
  const t = useTranslations("studio");
  const site = usePanelSite();
  const theme = useContext(CanvasTheme);
  const { breakpoint } = useCanvasBreakpoint();
  const label = def.meta.label;
  const text = typeof value === "string" ? value : "";
  const choice = { value: text, onChange, readOnly, ids };
  const capital = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
  switch (def.kind) {
    case "text":
    case "anchorId":
      return <TextControl def={def} value={value} onChange={onChange} readOnly={readOnly} ids={ids} />;
    case "number":
      return <NumberControl def={def} value={value} onChange={onChange} readOnly={readOnly} ids={ids} />;
    case "toggle":
      return <Switch id={ids.control} className="block" checked={value === true} disabled={readOnly} onCheckedChange={onChange} aria-labelledby={ids.label} />;
    case "select":
      return <Choice {...choice} options={[...def.options]} segmented={def.display !== "select"} />;
    case "step":
      return <Choice {...choice} options={def.steps.map((s) => ({ value: s, label: def.scale === "type" ? t("panel.typeStep", { step: s }) : s }))} />;
    case "length":
      return <LengthControl id={ids.control} theme={theme} label={label} scale={def.scale} width={breakpoints[breakpoint] || 375} value={value as LengthValue | null} empty={def.empty} onChange={onChange} disabled={readOnly} />;
    case "anchor":
      return <Choice {...choice} options={anchorPoints.map((a) => ({ value: a, label: t(`tune.origins.${a}`) }))} />;
    case "scheme":
      return <Choice {...choice} options={[{ value: "", label: t("panel.inherit") }, ...(theme?.schemes ?? []).map((s) => ({ value: s.id, label: s.name }))]} />;
    case "token":
      return <Choice {...choice} options={[{ value: "", label: t("panel.none") }, ...(theme?.palette ?? []).map((c) => ({ value: c.id, label: c.name }))]} />;
    case "buttonStyle":
      return <Choice {...choice} options={[{ value: "", label: t("panel.themeDefault") }, ...(theme?.buttons ?? []).map((b) => ({ value: b.id, label: b.name }))]} />;
    case "fontRole":
      return <Choice {...choice} options={fontRoles.map((r) => ({ value: r, label: capital(r) }))} />;
    case "emphasis":
      return <Choice {...choice} options={buttonEmphases.map((e) => ({ value: e, label: capital(e) }))} />;
    case "icon":
      return <IconControl value={text} onChange={onChange} readOnly={readOnly} ids={ids} />;
    case "preset":
      return <PresetField id={ids.control} def={def} value={value} onChange={onChange} readOnly={readOnly} />;
    case "duration":
      return <DurationField bare label={label} value={typeof value === "number" ? value : def.default} min={def.min} max={def.max} onChange={onChange} disabled={readOnly} />;
    case "easing":
      return (
        <div className={cn(readOnly && "pointer-events-none opacity-50")} inert={readOnly}>
          <EasingField bare label={label} value={text} onChange={onChange} />
        </div>
      );
    case "media":
      return <MediaField id={ids.control} label={label} accept={def.accept} site={site} value={(value as never) ?? null} onChange={onChange} readOnly={readOnly} />;
    case "link":
      return <LinkField id={ids.control} label={label} value={(value as never) ?? { kind: "url", value: "" }} onChange={onChange} readOnly={readOnly} />;
    case "decor":
      return <DecorField of={def.of} name={path} site={site} value={value} onChange={onChange} readOnly={readOnly} />;
    case "breaks":
      return <BreaksField of={def.of} name={path} site={site} value={value} onChange={onChange} readOnly={readOnly} />;
    case "css":
      return <CssField id={ids.control} value={typeof value === "string" ? value : undefined} onChange={onChange} readOnly={readOnly} />;
    default:
      return null;
  }
}
