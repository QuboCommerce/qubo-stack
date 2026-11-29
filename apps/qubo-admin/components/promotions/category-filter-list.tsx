"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { control } from "@/components/settings/controls";
import { cn } from "@qubo/shared/utils";

export type CategoryOption = { id: string; name: string; parentId: string | null; depth: number; total: number };

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Category checkboxes with a name filter. Filtered-out rows are only hidden,
 * so checked categories outside the filter are still submitted.
 */
export function CategoryFilterList({ name, categories, initial }: { name: string; categories: CategoryOption[]; initial: string[] }) {
  const t = useTranslations("promotions.codes.categoryFilter");
  const format = useFormatter();
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState(initial.length);
  const box = useRef<HTMLDivElement>(null);

  const count = () => setChecked(box.current?.querySelectorAll("input[type=checkbox]:checked").length ?? 0);

  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    // Reset fires before the inputs are restored.
    const reset = () => {
      setQuery("");
      setTimeout(count);
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, []);

  // A match keeps its parents visible so it stays readable in the tree.
  const visible = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return null;
    const byId = new Map(categories.map((c) => [c.id, c]));
    const show = new Set<string>();
    for (const c of categories) {
      if (!fold(c.name).includes(q)) continue;
      for (let n: CategoryOption | undefined = c; n && !show.has(n.id); n = n.parentId ? byId.get(n.parentId) : undefined) show.add(n.id);
    }
    return show;
  }, [categories, query]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1" data-form-ignore>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            className={cn(control, "h-9 pl-9")}
          />
        </div>
        <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums" aria-live="polite">
          {t("selected", { count: checked })}
        </span>
      </div>
      <div ref={box} onChange={count} className="max-h-64 overflow-y-auto rounded-lg border bg-card p-2 text-sm">
        {categories.map((c) => (
          <label
            key={c.id}
            className={cn("items-center gap-2 rounded px-1 py-1 hover:bg-accent/40", visible && !visible.has(c.id) ? "hidden" : "flex")}
            style={{ paddingLeft: `${c.depth * 1 + 0.25}rem` }}
          >
            <input type="checkbox" name={name} value={c.id} defaultChecked={initial.includes(c.id)} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{format.number(c.total)}</span>
          </label>
        ))}
        {visible && visible.size === 0 && <p className="px-1 py-3 text-center text-[13px] text-muted-foreground">{t("empty")}</p>}
      </div>
    </div>
  );
}
