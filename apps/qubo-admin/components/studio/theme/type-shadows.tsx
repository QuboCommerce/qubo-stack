"use client";

import type { Mode, TextShadow, Theme } from "@qubo/stylekit";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Group, SliderField, uniqueSlug } from "./controls";
import { AddButton, duplicateIn, NameInput, PaintField, PresetRows, type ThemeUpdate } from "./design-controls";
import { ThemeScope } from "./preview";
import { useCopyName } from "./use-labels";

/** Named shadows behind letters, picked on headings and text. */
export function TextShadows({ theme, update, mode }: { theme: Theme; update: ThemeUpdate; mode: Mode }) {
  const t = useTranslations("studio.theme.typography.textShadows");
  const copyName = useCopyName();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = theme.shape.textShadows;
  const open = list.find((s) => s.id === openId);
  const setList = (fn: (l: TextShadow[]) => TextShadow[], key?: string) => update((th) => ({ ...th, shape: { ...th.shape, textShadows: fn(th.shape.textShadows) } }), key);
  const patch = (id: string, p: Partial<TextShadow>, key: string) => setList((l) => l.map((s) => (s.id === id ? { ...s, ...p } : s)), `ts:${key}:${id}`);
  const px = (v: number) => `${v}px`;

  return (
    <Group title={t("title")} description={t("description")}>
      <PresetRows
        items={list}
        preview={(s) => (
          <ThemeScope theme={theme} mode={mode} className="rounded-md px-2 py-1">
            <span className="qb-font-heading text-lg leading-none" data-text-shadow={s.id} style={{ color: "var(--qb-heading)" }}>Aa</span>
          </ThemeScope>
        )}
        meta={(s) => `${s.x} ${s.y} ${s.blur}px · ${Math.round(s.color.alpha * 100)}%`}
        onOpen={(id) => setOpenId(openId === id ? null : id)}
        onDuplicate={(id) => {
          const copy = duplicateIn(list, id, copyName);
          setList(() => copy.list);
          setOpenId(copy.id);
        }}
        onDelete={(id) =>
          update((th) => ({
            ...th,
            shape: { ...th.shape, textShadows: th.shape.textShadows.filter((s) => s.id !== id) },
            buttons: th.buttons.map((b) => (b.textShadow === id ? { ...b, textShadow: null } : b)),
          }))
        }
      />
      {open && (
        <div className="space-y-3.5 rounded-lg bg-muted/60 p-3 ring-1 ring-border" data-text-shadow-editor={open.id}>
          <NameInput value={open.name} onChange={(name) => patch(open.id, { name }, "name")} />
          <ThemeScope theme={theme} mode={mode} className="rounded-md px-3 py-3">
            <p className="qb-font-heading text-2xl" data-text-shadow={open.id} style={{ color: "var(--qb-heading)" }}>{t("sample")}</p>
          </ThemeScope>
          <SliderField label={t("x")} value={open.x} min={-20} max={20} step={0.5} format={px} onChange={(x) => patch(open.id, { x }, "x")} />
          <SliderField label={t("y")} value={open.y} min={-20} max={20} step={0.5} format={px} onChange={(y) => patch(open.id, { y }, "y")} />
          <SliderField label={t("blur")} value={open.blur} min={0} max={40} step={0.5} format={px} onChange={(blur) => patch(open.id, { blur }, "blur")} />
          <PaintField theme={theme} mode={mode} label={t("colour")} value={open.color} onChange={(color) => patch(open.id, { color }, "color")} />
        </div>
      )}
      <AddButton
        label={t("add")}
        onClick={() => {
          const id = uniqueSlug("text-shadow", list.map((s) => s.id));
          setList((l) => [...l, { id, name: t("new"), x: 1, y: 1, blur: 2, color: { role: "text", alpha: 0.2 } }]);
          setOpenId(id);
        }}
      />
    </Group>
  );
}
