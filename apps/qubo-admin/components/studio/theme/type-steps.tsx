"use client";

import { breakpointNames, breakpoints, typeStepPx, type Breakpoint, type Theme, type TypeStep } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";

type Scale = Theme["typeset"]["scale"];

/** Exact sizes: px per type step at one breakpoint. An empty box takes the next smaller breakpoint. */
export function FixedSteps({ scale, steps, onChange }: { scale: Scale; steps: readonly TypeStep[]; onChange: (steps: Scale["steps"]) => void }) {
  const t = useTranslations("studio.theme.typography");
  const [bp, setBp] = useState<Breakpoint>("base");
  const nameOf = (b: Breakpoint) => (b === "base" ? t("allWidths") : t("fromWidth", { width: breakpoints[b] }));

  const set = (step: TypeStep, px: number | null) => {
    const all = { ...scale.steps };
    const sizes = all[`${step}`];
    if (px !== null) all[`${step}`] = { base: Math.round(typeStepPx(scale, step, 0)), ...sizes, [bp]: px };
    else if (bp === "base" || !sizes) delete all[`${step}`];
    else all[`${step}`] = { ...sizes, [bp]: undefined };
    onChange(all);
  };

  const setLeading = (step: TypeStep, lineHeight: number | null) => {
    const entry = scale.steps[`${step}`];
    if (entry) onChange({ ...scale.steps, [`${step}`]: { ...entry, lineHeight: lineHeight ?? undefined } });
  };

  return (
    <div data-fixed-steps>
      <div className="flex gap-0.5" role="group" aria-label={t("stepsBreakpoint")}>
        {breakpointNames.map((b) => {
          const own = b !== "base" && Object.values(scale.steps).some((s) => s?.[b] !== undefined);
          return (
            <button
              key={b}
              type="button"
              aria-pressed={b === bp}
              title={nameOf(b)}
              aria-label={nameOf(b)}
              onClick={() => setBp(b)}
              className={cn("relative h-7 flex-1 rounded text-[11px] transition-colors", b === bp ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
            >
              {b === "base" ? t("all") : b}
              {own && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2 text-[11px] text-muted-foreground" aria-hidden="true">
        <span className="w-6" />
        <span className="w-20">{t("size")}</span>
        <span>{t("lineHeight")}</span>
      </div>
      <ol className="mt-1 space-y-1">
        {steps.map((step) => {
          const own = scale.steps[`${step}`]?.[bp];
          return (
            <li key={step} className="flex items-center gap-2">
              <span className="w-6 shrink-0 font-mono text-[11px] text-muted-foreground">{step}</span>
              <NumberInput min={6} max={400} label={t("stepSize", { step, width: nameOf(bp) })} value={own} placeholder={String(Math.round(typeStepPx(scale, step, breakpoints[bp]) * 10) / 10)} onCommit={(px) => set(step, px)} />
              <span className="text-[11px] text-muted-foreground">px</span>
              <NumberInput
                min={0.8}
                max={2.4}
                label={t("stepLineHeight", { step })}
                hint={t("stepLineHeightHint")}
                value={scale.steps[`${step}`]?.lineHeight}
                placeholder={t("auto")}
                disabled={!scale.steps[`${step}`]}
                onCommit={(n) => setLeading(step, n)}
              />
              <span className="min-w-0 flex-1 truncate text-right text-[11px] text-muted-foreground">{own === undefined && (scale.steps[`${step}`] ? t("stepInherits") : t("stepFluid"))}</span>
              {own !== undefined && (
                <button type="button" onClick={() => set(step, null)} aria-label={t("stepReset", { step })} title={t("stepReset", { step })} className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
                  <RotateCcw className="size-3" />
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function NumberInput({ label, hint, value, placeholder, min, max, disabled, onCommit }: { label: string; hint?: string; value: number | undefined; placeholder: string; min: number; max: number; disabled?: boolean; onCommit: (n: number | null) => void }) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  useEffect(() => setText(value === undefined ? "" : String(value)), [value]);
  const commit = () => {
    const n = Number(text.replace(",", "."));
    if (!text.trim()) return value !== undefined && onCommit(null);
    if (!Number.isFinite(n)) return setText(value === undefined ? "" : String(value));
    const next = Math.min(max, Math.max(min, Math.round(n * 1000) / 1000));
    setText(String(next));
    if (next !== value) onCommit(next);
  };
  return (
    <Input
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      aria-label={label}
      title={hint}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className="h-7 w-14 px-1.5 text-right font-mono text-xs tabular-nums"
    />
  );
}
