"use client";

import { createUsePuck } from "@puckeditor/core";
import { isHiddenAt, isTuned, nodeSummary, registry, walkNodes, type DocumentData } from "@qubo/blocks";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useCanvasBreakpoint } from "./breakpoint-steps";

const usePuck = createUsePuck();

/** Text for a CSS `content`; `<` is escaped so a heading can never close the style element. */
const cssText = (s: string) => `"${s.replace(/[\\"<\n\r\f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;

const EYE_OFF = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.7 5.1A10.7 10.7 0 0 1 21.9 11.65a1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.44 2.49M14.08 14.16a3 3 0 0 1-4.24-4.24M17.48 17.5A10.75 10.75 0 0 1 2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14M2 2l20 20"/></svg>')}")`;

const PILL = "flex: none; margin-inline-start: 6px; padding: 0 6px; border-radius: 9px; font-size: 10px; line-height: 16px; font-weight: 500;";

/**
 * What the outline says about each block: its own words after its name, "Tuned" and "CSS"
 * badges, and an eye for what is hidden at the width on the canvas. Puck draws the outline
 * rows and only offers to replace the whole outline, so the marks are styles on its rows.
 */
export function OutlineMarks() {
  const t = useTranslations("studio.panel");
  const tTune = useTranslations("studio.tune");
  const data = usePuck((s) => s.appState.data);
  const { breakpoint } = useCanvasBreakpoint();
  const css = useMemo(() => {
    const rules: string[] = [];
    walkNodes(data as DocumentData, registry, ({ node }) => {
      const row = `.studio-outline [data-puck-layer-tree-id=${cssText(String(node.props.id))}] > :first-child`;
      const summary = nodeSummary(node, registry);
      if (summary) rules.push(`${row} [class*="Layer-name"]::after { content: ${cssText(summary)}; margin-inline-start: 6px; color: var(--muted-foreground); font-weight: 400; }`);
      if (isTuned(node.props.tune)) rules.push(`${row} [class*="Layer-title"]::after { content: ${cssText(tTune("tuned"))}; ${PILL} background: color-mix(in oklab, var(--primary) 10%, transparent); color: var(--primary); }`);
      if (typeof node.props.css === "string" && node.props.css.trim()) rules.push(`${row} [class*="Layer-clickable"]::after { content: "CSS"; ${PILL} background: var(--muted); color: var(--muted-foreground); }`);
      if (isHiddenAt(node.props, breakpoint))
        rules.push(
          `${row} [class*="Layer-icon"] svg { display: none; }`,
          `${row} [class*="Layer-icon"]::after { content: "" / ${cssText(t("hiddenHere"))}; display: block; width: 14px; height: 14px; background: currentColor; mask: ${EYE_OFF} center / contain no-repeat; }`,
          `${row} [class*="Layer-title"] { opacity: 0.6; }`,
        );
    });
    return rules.join("\n");
  }, [data, breakpoint, t, tTune]);
  return css ? <style data-outline-marks>{css}</style> : null;
}
