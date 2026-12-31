"use client";

import type { Responsive } from "@qubo/blocks";
import { breakpointNames, breakpoints, type Breakpoint } from "@qubo/stylekit";
import { cn } from "@qubo/shared/utils";
import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useContext } from "react";

/** The breakpoint the canvas shows, which is the one responsive values are edited at. */
const CanvasBreakpointContext = createContext<{ breakpoint: Breakpoint; show: (bp: Breakpoint) => void }>({ breakpoint: "base", show: () => {} });
export const CanvasBreakpoint = CanvasBreakpointContext.Provider;
export const useCanvasBreakpoint = () => useContext(CanvasBreakpointContext);

/** One button per breakpoint under a responsive value: which steps have their own value, and a reset for the current one. */
export function BreakpointSteps<T>({ label, value, onChange, readOnly }: { label: string; value: Responsive<T>; onChange: (v: Responsive<T>) => void; readOnly?: boolean }) {
  const t = useTranslations("studio.designFields");
  const { breakpoint, show } = useCanvasBreakpoint();
  const overridden = breakpoint !== "base" && value[breakpoint] !== undefined;
  const nameOf = (bp: Breakpoint) => (bp === "base" ? t("allWidths") : t("fromWidth", { width: breakpoints[bp] }));
  const reset = () => {
    const { [breakpoint]: _removed, ...rest } = value;
    onChange(rest as Responsive<T>);
  };
  return (
    <div className="mt-1.5 flex items-center gap-0.5" role="group" aria-label={t("breakpointsOf", { field: label })}>
      {breakpointNames.map((bp) => {
        const set = bp !== "base" && value[bp] !== undefined;
        return (
          <button
            key={bp}
            type="button"
            aria-pressed={bp === breakpoint}
            aria-label={set ? t("breakpointSet", { name: nameOf(bp) }) : nameOf(bp)}
            title={nameOf(bp)}
            onClick={() => show(bp)}
            className={cn(
              "relative flex h-6 min-w-7 items-center justify-center rounded px-1 text-[11px] transition-colors",
              bp === breakpoint ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            {bp === "base" ? t("all") : bp}
            {set && <span className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-primary" />}
          </button>
        );
      })}
      {overridden && (
        <button
          type="button"
          disabled={readOnly}
          onClick={reset}
          aria-label={t("resetBreakpoint", { name: nameOf(breakpoint) })}
          title={t("resetBreakpoint", { name: nameOf(breakpoint) })}
          className="ml-auto flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <RotateCcw className="size-3" />
        </button>
      )}
    </div>
  );
}
