import { CSS_PREFIX } from "@qubo/stylekit";
import type { CSSProperties } from "react";
import { f, type BlockContext } from "../core";
import { cx } from "./shared";

/** How one element comes in. Spread on a block, or wrapped in a group per part of it. */
export const entranceFields = {
  entrance: f.select(
    [
      { value: "inherit", label: "Inherit" },
      { value: "none", label: "None" },
      { value: "fade", label: "Fade in" },
      { value: "rise", label: "Rise" },
      { value: "slide-start", label: "Slide from the start" },
      { value: "slide-end", label: "Slide from the end" },
      { value: "scale", label: "Zoom" },
    ],
    { label: "Entrance", default: "inherit", display: "select", group: "style", description: "Plays once, on load or when it scrolls into view. Inherit follows what the element sits in, None opts out of a grid's entrance." },
  ),
  entranceDelay: f.duration({ label: "Entrance delay", default: 0, max: 1500, group: "style" }),
};

type EntranceValues = { [K in keyof typeof entranceFields]: (typeof entranceFields)[K]["default"] };

/** Class and variables for `entranceFields`, on the element itself or for the children of a grid. Nothing in the Studio canvas. */
export function entranceStyle({ entrance, entranceDelay }: EntranceValues, ctx: BlockContext, target: "self" | "items" = "self"): { className?: string; style?: CSSProperties } {
  if (entrance === "inherit" || ctx.isEditing || ctx.metadata.theme?.motion.profile === "none") return {};
  if (entrance === "none") return target === "self" ? { className: `${CSS_PREFIX}-enter-none` } : {};
  return {
    className: cx(`${CSS_PREFIX}-enter${target === "items" ? "-items" : ""}`, entrance.startsWith("slide") && `${CSS_PREFIX}-enter-x`),
    style: {
      [`--${CSS_PREFIX}-enter-name`]: `${CSS_PREFIX}-${entrance}`,
      [`--${CSS_PREFIX}-enter-time`]: entrance === "rise" ? "800ms" : "600ms",
      [`--${CSS_PREFIX}-enter-delay`]: `${entranceDelay}ms`,
    } as CSSProperties,
  };
}
