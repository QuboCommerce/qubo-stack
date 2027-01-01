"use client";

import { getPath, groupSummary, isChanged, isResponsive, isTuned, valueAt, visibleFields, type AnyFieldDef, type PanelField, type Responsive, type TuneValue } from "@qubo/blocks";
import { cn } from "@qubo/shared/utils";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { BreakpointSteps, useCanvasBreakpoint } from "../breakpoint-steps";
import { TuneField } from "../tune-field";
import { useOpenState, usePanelTarget } from "./context";
import { Control, isWide } from "./controls";
import { BuilderTag, ChangedDot, FieldRow } from "./field-row";
import { ListField, SlotField } from "./list-field";

/** Small groups inside a group are shown open: a second click would hide less than it saves. */
const SMALL_GROUP = 4;

export function useFieldText() {
  const t = useTranslations("studio.tune");
  return (def: AnyFieldDef) =>
    def.kind === "tune" ? { label: t("title") } : def.kind === "css" ? { label: t("css.label"), help: t("css.hint") } : { label: def.meta.label, help: def.meta.description };
}

const isBuilderOnly = (def: AnyFieldDef) => def.meta.audience === "builder" && def.kind !== "css";

function Section({ path, label, summary, changed, badge, builder, initialOpen, nested, children }: { path: string; label: string; summary?: string; changed: boolean; badge?: string; builder?: boolean; initialOpen: boolean; nested?: boolean; children: ReactNode }) {
  const { id } = usePanelTarget();
  const [open, setOpen] = useOpenState(`${id}/${path}`, initialOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen} data-panel-group={path} data-changed={changed || undefined} className={cn(nested ? "rounded-md border" : "-mx-4 border-t [&+[data-panel-group]]:mt-0")}>
      <CollapsibleTrigger type="button" className={cn("group flex w-full items-center gap-2 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset", nested ? "rounded-md px-2 py-1.5" : "px-4 py-2")}>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-xs font-medium">
            {label}
            {builder && <BuilderTag />}
            {badge && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] leading-none font-medium text-primary">{badge}</span>}
            {changed && !badge && <ChangedDot />}
          </span>
          {!open && summary && <span data-group-summary className="block truncate text-[11px] text-muted-foreground">{summary}</span>}
        </span>
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent className={cn("space-y-2", nested ? "border-t px-2 py-2" : "px-4 pt-1 pb-3")}>{children}</CollapsibleContent>
    </Collapsible>
  );
}

/** One field of the panel, whatever its kind. `open` shows a group unfolded. */
export function PanelRow({ field, open, nested }: { field: PanelField; open?: boolean; nested?: boolean }) {
  const { def, path } = field;
  const t = useTranslations("studio");
  const target = usePanelTarget();
  const { breakpoint } = useCanvasBreakpoint();
  const { label, help } = useFieldText()(def);
  const stored = getPath(target.props, path);
  const base = getPath(target.base, path) ?? def.default;
  // A block saved before the field existed renders its default, so that is what is shown.
  const value = stored === undefined ? base : stored;
  const changed = isChanged(def, stored, base);
  const { readOnly, summary } = target;
  const { audience } = summary;
  const set = (v: unknown) => target.write(path, v);
  const builder = isBuilderOnly(def);

  if (def.kind === "group") {
    const fields = visibleFields(def.fields, audience, path);
    return (
      <Section path={path} label={label} builder={builder} summary={groupSummary(def.fields, value, base, summary) || help} changed={changed} initialOpen={open ?? (nested ? fields.length <= SMALL_GROUP : false)} nested={nested}>
        {fields.map((f) => <PanelRow key={f.path} field={f} nested />)}
      </Section>
    );
  }
  if (def.kind === "tune")
    return (
      <Section path={path} label={label} changed={changed} badge={isTuned(value) ? t("tune.tuned") : undefined} initialOpen={open ?? false}>
        <div data-field-path={path} data-changed={changed || undefined}>
          <TuneField value={value as TuneValue | undefined} onChange={set} readOnly={readOnly} />
        </div>
      </Section>
    );

  if (def.kind === "responsive") {
    const own = (isResponsive(value) ? value : { base: value ?? getPath(base, "base") }) as Responsive<unknown>;
    const shown = valueAt(own, breakpoint);
    const setShown = (v: unknown) => set({ ...own, [breakpoint]: v });
    const inner = def.inner as AnyFieldDef;
    const steps = <BreakpointSteps label={label} value={own} onChange={set} readOnly={readOnly} />;
    if (inner.kind === "group")
      return (
        <div data-responsive-field={path} data-field-path={path} data-changed={changed || undefined} className="space-y-1.5">
          <p className="text-xs font-medium">{label}</p>
          {visibleFields(inner.fields, audience).map((f) => (
            <FieldRow key={f.key} label={f.def.meta.label} help={f.def.meta.description} layout={layoutOf(f.def)} path={`${path}.${breakpoint}.${f.key}`} changed={false}>
              {(ids) => <Control def={f.def} path={`${path}.${breakpoint}.${f.key}`} value={getPath(shown, f.key)} onChange={(v) => setShown({ ...(shown as object), [f.key]: v })} readOnly={readOnly} ids={ids} />}
            </FieldRow>
          ))}
          {steps}
        </div>
      );
    return (
      <div data-responsive-field={path}>
        <FieldRow label={label} help={help} builder={builder} layout={layoutOf(inner)} path={path} changed={changed} below={steps}>
          {(ids) => <Control def={inner} path={`${path}.${breakpoint}`} value={shown} onChange={setShown} readOnly={readOnly} ids={ids} />}
        </FieldRow>
      </div>
    );
  }

  if (def.kind === "richtext")
    return (
      <div data-field-path={path} data-changed={changed || undefined}>
        {target.richtext(field)}
      </div>
    );

  return (
    <FieldRow label={label} help={help} builder={builder} layout={layoutOf(def)} path={path} changed={changed}>
      {(ids) =>
        def.kind === "list" ? (
          <ListField def={def} path={path} value={value} onChange={set} renderFields={(itemPath) => visibleFields(def.item, audience, itemPath).map((f) => <PanelRow key={f.key} field={f} nested />)} />
        ) : def.kind === "slot" ? (
          <SlotField value={value} />
        ) : (
          <Control def={def} path={path} value={value} onChange={set} readOnly={readOnly} ids={ids} />
        )
      }
    </FieldRow>
  );
}

const layoutOf = (def: AnyFieldDef) => (isWide(def) ? "wide" : def.kind === "toggle" ? "inline" : "compact");
