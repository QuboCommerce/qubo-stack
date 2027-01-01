"use client";

import type { LengthScale, LengthValue } from "@qubo/blocks";
import { frameLengthPx, radiusSteps, spaceSteps, type SpaceStep, type Theme } from "@qubo/stylekit";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";

const EXACT = "__px";
const EMPTY = "__empty";
const stepsOf = { gap: Object.keys(spaceSteps) as SpaceStep[], radius: radiusSteps };
const maxPx = { gap: 400, radius: 200 };

/**
 * A length: the theme's scale first, an exact number of px when the scale has no match.
 * `width` is the viewport the px behind a step are worked out for. `empty` names the choice of no value.
 */
export function LengthControl({ theme, label, scale, width, value, empty, onChange, disabled, id }: {
  theme: Theme | null;
  label: string;
  scale: LengthScale;
  width: number;
  value: LengthValue | null;
  empty?: string;
  onChange: (v: LengthValue | null) => void;
  disabled?: boolean;
  id?: string;
}) {
  const t = useTranslations("studio.theme.frame");
  const px = (v: LengthValue) => (theme ? Math.round(frameLengthPx(theme, v, scale, width)) : "px" in v ? v.px : 0);
  const exact = value && "px" in value ? value.px : undefined;
  const pick = (v: string) => onChange(v === EMPTY ? null : v === EXACT ? { px: value ? Math.min(maxPx[scale], px(value)) : 0 } : ({ step: v } as LengthValue));
  return (
    <div className="flex gap-2">
      <Select value={!value ? EMPTY : "px" in value ? EXACT : value.step} onValueChange={pick} disabled={disabled}>
        <SelectTrigger id={id} size="sm" className="h-8 min-w-0 flex-1 text-xs" aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent position="popper" className="max-h-80">
          {empty && <SelectItem value={EMPTY} className="text-xs">{empty}</SelectItem>}
          {stepsOf[scale].map((step) => (
            <SelectItem key={step} value={step} className="text-xs">
              {step === "none" ? t("none") : step === "full" ? t("full") : theme ? t("step", { step, px: px({ step } as LengthValue) }) : step}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={EXACT} className="text-xs">{t("exact")}</SelectItem>
        </SelectContent>
      </Select>
      {exact !== undefined && (
        <Input
          type="number"
          min={0}
          max={maxPx[scale]}
          value={exact}
          disabled={disabled}
          aria-label={t("exactOf", { field: label })}
          className="h-8 w-16 text-xs"
          onChange={(e) => onChange({ px: Math.min(maxPx[scale], Math.max(0, Number(e.target.value) || 0)) })}
        />
      )}
    </div>
  );
}
