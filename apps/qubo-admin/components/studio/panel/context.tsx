"use client";

import type { PanelField, SummaryContext } from "@qubo/blocks";
import { createContext, useContext, useEffect, useRef, useState } from "react";

/** What the panel needs to know about the document being edited. Stable while the Studio is open. */
export type PanelSite = {
  slug: string;
  id: string;
  documentId: string;
  audience: "merchant" | "builder";
  /** Header and footer documents have no page settings. */
  isGroup: boolean;
  /** Pages a text link can point at; `slug` is "home" for the home page. */
  pages: { slug: string; label: string; path: string }[];
};

export const PanelSiteContext = createContext<PanelSite | null>(null);
export const usePanelSite = () => {
  const site = useContext(PanelSiteContext);
  if (!site) throw new Error("The settings panel needs PanelSiteContext");
  return site;
};

/** The selected block (or the page) and how to change it. */
export type PanelTarget = {
  /** Block id, "root" for page settings. */
  id: string;
  props: Record<string, unknown>;
  /** Props a new block of this type has, to tell what was changed. */
  base: unknown;
  readOnly: boolean;
  /** `path` is dotted, list items by index: `items.0.title`. */
  write: (path: string, value: unknown) => void;
  summary: SummaryContext;
  /** Puck's own editor of a rich text field. */
  richtext: (field: PanelField) => React.ReactNode;
};

const TargetContext = createContext<PanelTarget | null>(null);
export const PanelTargetProvider = TargetContext.Provider;
export const usePanelTarget = () => {
  const target = useContext(TargetContext);
  if (!target) throw new Error("Panel fields render inside the settings panel");
  return target;
};

/**
 * Text as typed. The document answers a render later, so an answer to an earlier keystroke
 * must not replace what was typed since; anything else (undo, a colleague) does.
 */
export function useDraft<T>(value: T, commit: (v: T) => void): [T, (v: T) => void] {
  const [draft, setDraft] = useState(value);
  const pending = useRef<T[]>([]);
  useEffect(() => {
    const at = pending.current.indexOf(value);
    if (at >= 0) pending.current.splice(0, at + 1);
    else {
      pending.current = [];
      setDraft(value);
    }
  }, [value]);
  return [
    draft,
    (v) => {
      pending.current.push(v);
      setDraft(v);
      commit(v);
    },
  ];
}

// Open groups survive selecting another block and coming back.
const openGroups = new Map<string, boolean>();
export function useOpenState(key: string, initial: boolean): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(() => openGroups.get(key) ?? initial);
  return [
    open,
    (next) => {
      openGroups.set(key, next);
      setOpen(next);
    },
  ];
}
