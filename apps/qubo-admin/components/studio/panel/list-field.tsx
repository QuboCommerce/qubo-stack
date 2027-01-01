"use client";

import { createUsePuck, useGetPuck } from "@puckeditor/core";
import { defaultsOf, itemSummary, nodeSummary, registry, type AnyFieldDef, type SlotNode } from "@qubo/blocks";
import { cn } from "@qubo/shared/utils";
import { ChevronRight, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { usePanelTarget } from "./context";

type ListDef = Extract<AnyFieldDef, { kind: "list" }>;
type Item = Record<string, unknown>;

let lastKey = 0;
const newKey = () => `item-${++lastKey}`;

const iconButton = "flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40";

/** Items as one line each; a click opens one in place, the handle sorts. */
export function ListField({ def, path, value, onChange, renderFields }: { def: ListDef; path: string; value: unknown; onChange: (v: Item[]) => void; renderFields: (itemPath: string) => ReactNode }) {
  const t = useTranslations("studio.panel");
  const { readOnly, summary } = usePanelTarget();
  const items = Array.isArray(value) ? (value as Item[]) : [];
  // Keys follow items through a sort. Undo or a colleague changing the length only touches the end.
  const keys = useRef<string[]>([]);
  while (keys.current.length < items.length) keys.current.push(newKey());
  keys.current.length = items.length;
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const full = def.max !== undefined && items.length >= def.max;
  const atMin = items.length <= (def.min ?? 0);
  const commit = (next: Item[], nextKeys: string[]) => {
    keys.current = nextKeys;
    onChange(next);
  };
  const insert = (at: number, item: Item, show: boolean) => {
    const key = newKey();
    if (show) setOpen((o) => new Set(o).add(key));
    commit(items.toSpliced(at, 0, item), keys.current.toSpliced(at, 0, key));
  };
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= items.length) return;
    const moved = <T,>(all: T[]) => all.toSpliced(from, 1).toSpliced(to, 0, all[from]!);
    commit(moved(items), moved(keys.current));
  };
  const toggle = (key: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** Gap the pointer is over: 0 before the first item, `length` after the last. */
  const gapAt = (y: number) => {
    const rows = [...(list.current?.children ?? [])];
    const i = rows.findIndex((row) => {
      const box = row.getBoundingClientRect();
      return y < box.top + box.height / 2;
    });
    return i < 0 ? rows.length : i;
  };
  const onPointerDown = (from: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (readOnly || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from, to: from });
  };
  const drop = () => {
    if (drag) move(drag.from, drag.to > drag.from ? drag.to - 1 : drag.to);
    setDrag(null);
  };

  return (
    <div className="relative" data-list-field={path}>
      {items.length > 0 && (
        <ul ref={list} className="rounded-md border">
          {items.map((item, i) => {
            const key = keys.current[i]!;
            const isOpen = open.has(key);
            const name = `${def.itemLabel} ${i + 1}`;
            const line = itemSummary(def.item, def.summary, item, summary) || name;
            const label = t("itemActions", { item: line });
            return (
              <li
                key={key}
                data-list-item={i}
                className={cn(
                  "relative not-first:border-t",
                  drag?.from === i && "opacity-50",
                  drag?.to === i && "before:absolute before:inset-x-0 before:-top-px before:z-10 before:h-0.5 before:bg-primary",
                  drag?.to === items.length && i === items.length - 1 && "after:absolute after:inset-x-0 after:-bottom-px after:z-10 after:h-0.5 after:bg-primary",
                )}
              >
                <div className="flex h-8 items-center gap-0.5 px-1">
                  <button
                    type="button"
                    data-list-handle
                    disabled={readOnly}
                    aria-label={t("moveItem", { item: line })}
                    title={t("moveHint")}
                    className={cn(iconButton, "w-5 cursor-grab touch-none active:cursor-grabbing")}
                    onPointerDown={onPointerDown(i)}
                    onPointerMove={(e) => drag && setDrag({ from: drag.from, to: gapAt(e.clientY) })}
                    onPointerUp={drop}
                    onPointerCancel={() => setDrag(null)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && drag) {
                        e.stopPropagation();
                        return setDrag(null);
                      }
                      const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : null;
                      if (to === null) return;
                      e.preventDefault();
                      move(i, to);
                      // React may move the focused row in the DOM, which drops its focus.
                      const handle = e.currentTarget;
                      requestAnimationFrame(() => handle.focus());
                    }}
                  >
                    <GripVertical className="size-3.5" />
                  </button>
                  <button type="button" aria-expanded={isOpen} onClick={() => toggle(key)} className="flex h-full min-w-0 flex-1 items-center gap-1 rounded text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                    <ChevronRight className={cn("size-3 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} />
                    <span className="truncate">{line}</span>
                  </button>
                  <div role="group" aria-label={label} className="flex">
                    <button type="button" disabled={readOnly || full} aria-label={t("duplicateItem", { item: line })} title={t("duplicate")} className={iconButton} onClick={() => insert(i + 1, structuredClone(item), false)}>
                      <Copy className="size-3" />
                    </button>
                    <button type="button" disabled={readOnly || atMin} aria-label={t("deleteItem", { item: line })} title={t("delete")} className={cn(iconButton, "hover:text-destructive")} onClick={() => commit(items.toSpliced(i, 1), keys.current.toSpliced(i, 1))}>
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
                {isOpen && <div className="space-y-2 border-t bg-muted/30 px-2.5 py-2.5">{renderFields(`${path}.${i}`)}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {/* In the line of the field's name while there are items, so a list costs no extra row. */}
      <button
        type="button"
        data-list-add
        disabled={readOnly || full}
        aria-label={t("addItem", { item: def.itemLabel })}
        onClick={() => insert(items.length, defaultsOf(def.item) as Item, true)}
        className={cn(
          "flex items-center justify-center gap-1 rounded text-[11px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
          items.length ? "absolute right-0 bottom-full h-5 px-1" : "h-8 w-full border border-dashed",
        )}
      >
        <Plus className="size-3" /> {def.itemLabel}
      </button>
    </div>
  );
}

const usePuck = createUsePuck();

/** The blocks inside a slot. They are edited on the canvas; from here they can be selected. */
export function SlotField({ value }: { value: unknown }) {
  const t = useTranslations("studio.panel");
  const dispatch = usePuck((s) => s.dispatch);
  const getPuck = useGetPuck();
  const nodes = Array.isArray(value) ? (value as SlotNode[]) : [];
  if (!nodes.length) return <p className="rounded-md border border-dashed px-2 py-2 text-xs text-muted-foreground">{t("emptySlot")}</p>;
  return (
    <ul className="divide-y rounded-md border" data-slot-field>
      {nodes.map((node) => {
        const line = nodeSummary(node, registry);
        return (
          <li key={String(node.props.id)}>
            <button
              type="button"
              className="flex h-8 w-full items-center gap-2 px-2 text-left text-xs outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50"
              onClick={() => dispatch({ type: "setUi", ui: { itemSelector: getPuck().getSelectorForId(String(node.props.id)) ?? null } })}
            >
              <span className="shrink-0">{registry.get(node.type)?.label ?? node.type}</span>
              <span className="truncate text-muted-foreground">{line}</span>
              <ChevronRight className="ml-auto size-3 shrink-0 text-muted-foreground" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
