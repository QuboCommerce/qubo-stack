"use client";

import { ActionBar, createUsePuck, type Field } from "@puckeditor/core";
import {
  anchorPoints,
  cleanTune,
  DocumentFonts,
  isTuned,
  nodeCss,
  registry,
  sanitizeCss,
  tuneAt,
  tuneBounds,
  tuneHeightUnits,
  tuneLengthUnits,
  tunedSteps,
  walkNodes,
  type DocumentData,
  type FieldAdapters,
  type Tune,
  type TuneKey,
  type TuneValue,
} from "@qubo/blocks";
import type { Theme } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { useTranslations } from "next-intl";
import { createContext, useContext, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { BreakpointSteps, useCanvasBreakpoint } from "./breakpoint-steps";

const usePuck = createUsePuck();

type Bounds = { min: number; max: number; step: number };
const clamp = (n: number, b: Bounds) => Math.min(b.max, Math.max(b.min, n));
/** Keeps a nudged or clamped number on the field's step (0.01 for scale) without float noise. */
const snap = (n: number, b: Bounds) => Number((Math.round(n / b.step) * b.step).toFixed(4));

const input = "h-7 w-full min-w-0 rounded-md border bg-background px-2 text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50";
const select = "h-7 shrink-0 rounded-md border bg-background px-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="w-24 shrink-0 truncate text-muted-foreground" title={label}>{label}</span>
      <span className="flex min-w-0 flex-1 items-center gap-1">{children}</span>
    </label>
  );
}

/**
 * A number that is unset when empty. The text is kept as typed until blur, so a
 * value passing through an out-of-range state ("0" on the way to "0.5") is not rewritten.
 */
function NumberInput({ name, value, inherited, bounds, onChange, disabled }: { name: string; value: number | undefined; inherited: number | undefined; bounds: Bounds; onChange: (v: number | undefined) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      data-tune={name}
      className={input}
      disabled={disabled}
      value={draft ?? (value === undefined ? "" : String(value))}
      placeholder={inherited === undefined ? "" : String(inherited)}
      min={bounds.min}
      max={bounds.max}
      step={bounds.step}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const n = Number(text);
        if (text === "") onChange(undefined);
        else if (Number.isFinite(n) && n >= bounds.min && n <= bounds.max) onChange(n);
      }}
      onBlur={() => {
        if (draft !== null && draft !== "" && Number.isFinite(Number(draft))) onChange(snap(clamp(Number(draft), bounds), bounds));
        setDraft(null);
      }}
    />
  );
}

const numberRows = [
  ["x", "px"],
  ["y", "px"],
  ["scale", ""],
  ["rotate", "°"],
] as const;
const sizeRows = [
  ["width", tuneLengthUnits],
  ["maxWidth", tuneLengthUnits],
  ["minWidth", tuneLengthUnits],
  ["minHeight", tuneHeightUnits],
] as const;
const lastRows = [
  ["order", ""],
  ["z", ""],
  ["opacity", ""],
] as const;

function TuneField({ value, onChange, readOnly }: { value: TuneValue | undefined; onChange: (v: TuneValue | undefined) => void; readOnly?: boolean }) {
  const t = useTranslations("studio.tune");
  const { breakpoint } = useCanvasBreakpoint();
  const own: Tune = value?.[breakpoint] ?? {};
  // What the step below hands down: shown as the placeholder of an unset key.
  const below = useMemo(() => tuneAt({ ...value, [breakpoint]: undefined }, breakpoint), [value, breakpoint]);
  const set = <K extends TuneKey>(key: K, v: Tune[K]) => onChange(cleanTune({ ...value, [breakpoint]: { ...own, [key]: v } }));

  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    const axis = e.key === "ArrowLeft" || e.key === "ArrowRight" ? "x" : e.key === "ArrowUp" || e.key === "ArrowDown" ? "y" : null;
    // Inside an input the arrows keep their own meaning (caret, stepping the number).
    if (!axis || readOnly || (e.target as HTMLElement).closest("input, select, textarea")) return;
    e.preventDefault();
    const by = (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) * (e.shiftKey ? 10 : 1);
    set(axis, clamp((own[axis] ?? below[axis] ?? 0) + by, tuneBounds[axis]));
  };

  const margin = (key: "ml" | "mr") => {
    const current = own[key];
    return (
      <Row key={key} label={t(`keys.${key}`)}>
        <NumberInput name={key} value={typeof current === "number" ? current : undefined} inherited={typeof below[key] === "number" ? below[key] : undefined} bounds={tuneBounds[key]} onChange={(v) => set(key, v)} disabled={readOnly || current === "auto"} />
        <button type="button" data-tune={`${key}-auto`} aria-pressed={current === "auto"} disabled={readOnly} onClick={() => set(key, current === "auto" ? undefined : "auto")} className={cn(select, "px-2", current === "auto" && "bg-muted font-medium")}>
          {t("auto")}
        </button>
      </Row>
    );
  };

  return (
    <div data-tune-field data-tuned={isTuned(value) || undefined} tabIndex={0} onKeyDown={nudge} className="space-y-1.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
      <div className="flex items-center gap-2">
        <p className="text-xs font-medium">{t("title")}</p>
        {isTuned(value) && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">{t("tuned")}</span>}
      </div>
      <p className="text-[11px] text-muted-foreground">{t("hint")}</p>
      {numberRows.map(([key, unit]) => (
        <Row key={key} label={t(`keys.${key}`)}>
          <NumberInput name={key} value={own[key]} inherited={below[key]} bounds={tuneBounds[key]} onChange={(v) => set(key, v)} disabled={readOnly} />
          {unit && <span className="w-4 shrink-0 text-muted-foreground">{unit}</span>}
        </Row>
      ))}
      <Row label={t("keys.origin")}>
        <select data-tune="origin" className={cn(select, "w-full")} disabled={readOnly} value={own.origin ?? ""} onChange={(e) => set("origin", (e.target.value || undefined) as Tune["origin"])}>
          <option value="">{below.origin ? t(`origins.${below.origin}`) : t("origins.center")}</option>
          {anchorPoints.map((a) => (
            <option key={a} value={a}>{t(`origins.${a}`)}</option>
          ))}
        </select>
      </Row>
      {sizeRows.map(([key, units]) => {
        const current = own[key];
        const unit = current?.u ?? below[key]?.u ?? "px";
        return (
          <Row key={key} label={t(`keys.${key}`)}>
            <NumberInput name={key} value={current?.v} inherited={below[key]?.v} bounds={tuneBounds.size} onChange={(v) => set(key, (v === undefined ? undefined : { v, u: unit }) as never)} disabled={readOnly} />
            <select data-tune={`${key}-unit`} aria-label={t("unitOf", { field: t(`keys.${key}`) })} className={select} disabled={readOnly || !current} value={unit} onChange={(e) => current && set(key, { v: current.v, u: e.target.value } as never)}>
              {units.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </Row>
        );
      })}
      {(["mt", "mb"] as const).map((key) => (
        <Row key={key} label={t(`keys.${key}`)}>
          <NumberInput name={key} value={own[key]} inherited={below[key]} bounds={tuneBounds[key]} onChange={(v) => set(key, v)} disabled={readOnly} />
          <span className="w-4 shrink-0 text-muted-foreground">px</span>
        </Row>
      ))}
      {margin("ml")}
      {margin("mr")}
      {lastRows.map(([key]) => (
        <Row key={key} label={t(`keys.${key}`)}>
          <NumberInput name={key} value={own[key]} inherited={below[key]} bounds={tuneBounds[key]} onChange={(v) => set(key, v)} disabled={readOnly} />
        </Row>
      ))}
      <Row label={t("keys.hide")}>
        <select data-tune="hide" className={cn(select, "w-full")} disabled={readOnly} value={own.hide === undefined ? "" : String(own.hide)} onChange={(e) => set("hide", e.target.value === "" ? undefined : e.target.value === "true")}>
          <option value="">{below.hide ? t("hide.followHidden") : t("hide.followShown")}</option>
          <option value="true">{t("hide.hidden")}</option>
          <option value="false">{t("hide.shown")}</option>
        </select>
      </Row>
      {/* Same switch as every per-width field; the dot marks widths with their own tune. */}
      <BreakpointSteps label={t("title")} value={(value ?? { base: {} }) as TuneValue} onChange={(v) => onChange(cleanTune(v))} readOnly={readOnly} />
      <div className="flex gap-1.5 pt-0.5">
        <button type="button" data-tune="reset-breakpoint" disabled={readOnly || !tunedSteps(value).includes(breakpoint)} onClick={() => onChange(cleanTune({ ...value, [breakpoint]: undefined }))} className={cn(select, "flex-1 px-2")}>
          {t("resetBreakpoint")}
        </button>
        <button type="button" data-tune="reset-all" disabled={readOnly || !isTuned(value)} onClick={() => onChange(undefined)} className={cn(select, "flex-1 px-2")}>
          {t("resetAll")}
        </button>
      </div>
    </div>
  );
}

export const tuneFieldAdapter: NonNullable<FieldAdapters["tune"]> = (def) =>
  ({
    type: "custom",
    label: def.meta.label,
    render: ({ value, onChange, readOnly }) => <TuneField value={value as TuneValue | undefined} onChange={onChange} readOnly={readOnly} />,
  }) satisfies Field;

function CssField({ value, onChange, readOnly }: { value: string | undefined; onChange: (v: string | undefined) => void; readOnly?: boolean }) {
  const t = useTranslations("studio.tune.css");
  const check = sanitizeCss(value ?? "");
  return (
    <div data-css-field className="space-y-1.5">
      <p className="text-xs font-medium">{t("label")}</p>
      <p className="text-[11px] text-muted-foreground">{t("hint")}</p>
      <textarea
        data-tune="css"
        className="min-h-28 w-full rounded-md border bg-background p-2 font-mono text-[11px] leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
        spellCheck={false}
        disabled={readOnly}
        value={value ?? ""}
        placeholder={"& img { filter: grayscale(1) }"}
        aria-invalid={!check.ok}
        onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)}
      />
      {!check.ok && (
        <p role="alert" data-css-error className="text-[11px] text-destructive">
          {t("rejected", { reason: check.message })}
        </p>
      )}
    </div>
  );
}

export const cssFieldAdapter: NonNullable<FieldAdapters["css"]> = (def) =>
  ({
    type: "custom",
    label: def.meta.label,
    render: ({ value, onChange, readOnly }) => <CssField value={typeof value === "string" ? value : undefined} onChange={onChange} readOnly={readOnly} />,
  }) satisfies Field;

// ------------------------------------------------------------------ canvas ---

const isTunedNode = (props: Record<string, unknown> | undefined) => isTuned(props?.tune) || (typeof props?.css === "string" && props.css.trim() !== "");

/**
 * Puck sizes every slot element to 100% of its parent. A slot that is a block's
 * own root (Stack, Grid, Button group) is a layout item, so in the canvas it
 * keeps the size it has on the storefront. An empty one stays full size so it can be found and dropped into.
 */
const slotRootReset = "[data-qb-node][data-puck-dropzone]:not(:empty) { width: auto; height: auto; }";

/**
 * Puck saves inline text from `innerText`, which returns it as drawn. A label the
 * theme shows in capitals would be stored in capitals, so it takes its own case while it is typed.
 * Matched on contenteditable: Puck drops its own overlay attribute while it compares the two.
 */
const inlineTextCase = '[contenteditable="plaintext-only"]:focus { text-transform: none !important; }';

/** The document's node stylesheet, printed inside the canvas iframe as the storefront prints it. */
export function CanvasNodeStyles() {
  const data = usePuck((s) => s.appState.data);
  const css = useMemo(() => nodeCss(data as DocumentData, registry), [data]);
  return <style data-qb-nodes="page" dangerouslySetInnerHTML={{ __html: `${slotRootReset}\n${inlineTextCase}\n${css}` }} />;
}

/** The theme being edited, for what renders inside the canvas iframe. */
export const CanvasTheme = createContext<Theme | null>(null);

/** Google font cuts the document asks for on top of the theme's, as the storefront loads them. */
export function CanvasFonts() {
  const data = usePuck((s) => s.appState.data);
  const theme = useContext(CanvasTheme);
  return theme ? <DocumentFonts theme={theme} data={[data as DocumentData]} registry={registry} /> : null;
}

/** The selection label on the canvas, with a mark when the selected node is tuned. */
export function TunedActionBar({ label, children, parentAction }: { label?: string; children: ReactNode; parentAction: ReactNode }) {
  const t = useTranslations("studio.tune");
  const tuned = usePuck((s) => isTunedNode(s.selectedItem?.props));
  return (
    <ActionBar>
      <ActionBar.Group>
        {parentAction}
        {label && <ActionBar.Label label={tuned ? t("tunedLabel", { label }) : label} />}
      </ActionBar.Group>
      <ActionBar.Group>{children}</ActionBar.Group>
    </ActionBar>
  );
}

/** Marks tuned nodes in the outline. Puck draws the layer rows itself, so the mark is a generated rule per node id. */
export function OutlineTunedBadges() {
  const t = useTranslations("studio.tune");
  const data = usePuck((s) => s.appState.data);
  const selectors = useMemo(() => {
    const out: string[] = [];
    walkNodes(data as DocumentData, registry, ({ node }) => {
      const id = node.props.id;
      if (id && /^[\w.:-]+$/.test(id) && isTunedNode(node.props)) out.push(`[data-puck-layer-tree-id="${id}"] > :first-child [class*="Layer-name"]::after`);
    });
    return out;
  }, [data]);
  if (!selectors.length) return null;
  const css = `${selectors.join(",\n")} { content: ${JSON.stringify(t("tuned"))}; margin-inline-start: 6px; padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 500; color: var(--primary); background: color-mix(in oklab, var(--primary) 10%, transparent); }`;
  return <style data-tuned-badges dangerouslySetInnerHTML={{ __html: css }} />;
}
