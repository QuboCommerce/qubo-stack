"use client";

import { cn } from "@qubo/shared/utils";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function BuilderTag() {
  const t = useTranslations("studio.panel");
  return <span className="shrink-0 rounded bg-muted px-1 py-px text-[10px] font-normal text-muted-foreground">{t("builder")}</span>;
}

export function ChangedDot() {
  const t = useTranslations("studio.panel");
  return <span role="img" aria-label={t("changed")} title={t("changed")} data-changed-dot className="size-1.5 shrink-0 rounded-full bg-primary" />;
}

/** A field name; its help text opens on hover and is read out with the field. */
export function FieldName({ label, help, helpId, htmlFor, id, builder }: { label: string; help?: string; helpId?: string; htmlFor?: string; id?: string; builder?: boolean }) {
  const name = (
    <label id={id} htmlFor={htmlFor} className={cn("text-xs leading-tight text-foreground/80", help && "cursor-help decoration-muted-foreground/60 decoration-dotted underline-offset-4 hover:underline")}>
      {label}
    </label>
  );
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {help ? (
        <Tooltip>
          <TooltipTrigger asChild>{name}</TooltipTrigger>
          <TooltipContent side="left" sideOffset={8} className="max-w-64">{help}</TooltipContent>
        </Tooltip>
      ) : (
        name
      )}
      {help && <span id={helpId} className="sr-only">{help}</span>}
      {builder && <BuilderTag />}
    </span>
  );
}

export type RowIds = { control: string; label: string };

/** One field: name left and control right when it fits on a line, else the name above. */
export function FieldRow({
  label,
  help,
  builder,
  layout,
  path,
  changed,
  below,
  children,
}: {
  label: string;
  help?: string;
  builder?: boolean;
  /** `inline` gives the name all the room a small control leaves. */
  layout: "compact" | "inline" | "wide";
  path: string;
  changed: boolean;
  /** Under the row at full width: the breakpoint markers. */
  below?: ReactNode;
  children: (ids: RowIds) => ReactNode;
}) {
  const base = useId();
  const ids = { control: `${base}-control`, label: `${base}-label` };
  const help_ = help ? `${base}-help` : undefined;
  return (
    <div role="group" aria-labelledby={ids.label} aria-describedby={help_} data-field-path={path} data-changed={changed || undefined} className="min-w-0">
      <div className={cn(layout === "wide" ? "grid gap-1" : layout === "inline" ? "flex min-h-8 items-center justify-between gap-3" : "grid min-h-8 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-2")}>
        <FieldName label={label} help={help} helpId={help_} id={ids.label} htmlFor={ids.control} builder={builder} />
        <div className="min-w-0">{children(ids)}</div>
      </div>
      {below}
    </div>
  );
}
