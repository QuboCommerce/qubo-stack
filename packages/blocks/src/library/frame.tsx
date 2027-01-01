import { frameLength, tokenVar } from "@qubo/stylekit";
import type { CSSProperties } from "react";
import { f, mapResponsive, responsiveStyle, type LengthValue, type Responsive } from "../core";

/** Corners, shadow and border of a picture or video frame. */
export const frameFields = ({ shadow = "" } = {}) => ({
  radius: f.responsive(f.length("radius", { label: "Corners", default: { step: "lg" } })),
  shadow: f.preset("shadow", { label: "Shadow", default: shadow }),
  border: f.group(
    {
      width: f.number({ label: "Width", default: 0, min: 0, max: 4, step: 0.5, unit: "px" }),
      color: f.token({ label: "Colour", description: "Empty: the text colour, faint." }),
      opacity: f.number({ label: "Opacity", default: 100, min: 5, max: 100, step: 5, unit: "%", description: "Of the chosen colour." }),
    },
    { label: "Border", group: "style" },
  ),
});

export type FrameValues = { radius: Responsive<LengthValue | null>; shadow: string; border: { width: number; color: string; opacity: number } };

/** Class and variables for an element that carries `qb-frame`. */
export function frameStyle({ radius, shadow, border }: FrameValues): { className: string; style: CSSProperties } {
  const corners = responsiveStyle({ radius: mapResponsive(radius, (v) => frameLength(v ?? { step: "none" }, "radius")) });
  const line = border.color ? `color-mix(in srgb, var(${tokenVar(border.color)}) ${border.opacity}%, transparent)` : "color-mix(in oklab, currentColor 20%, transparent)";
  return {
    className: ["qb-frame", corners.className].filter(Boolean).join(" "),
    style: {
      ...corners.style,
      ...(shadow ? { "--qb-frame-shadow": `var(--qb-shadow-${shadow}, none)` } : {}),
      ...(border.width ? { border: `${border.width}px solid ${line}` } : {}),
    } as CSSProperties,
  };
}

/** Block migration: corners become a step or px per breakpoint, `none` becomes no shadow, a border switch becomes a width. */
export function toFrame(props: Record<string, unknown>): Record<string, unknown> {
  const { radius, shadow, border, ...rest } = props;
  return {
    ...rest,
    ...(radius === undefined ? {} : { radius: typeof radius === "string" ? { base: { step: radius } } : radius }),
    ...(shadow === undefined ? {} : { shadow: shadow === "none" ? "" : shadow }),
    ...(typeof border === "boolean" ? { border: { width: border ? 1 : 0, color: "", opacity: 100 } } : border === undefined ? {} : { border }),
  };
}

export const frameCss = /* css */ `
@property --qb-frame-shadow { syntax: "*"; inherits: false; }
.qb-frame { border-radius: var(--qb-frame-radius, 0); box-shadow: var(--qb-frame-shadow, none); }`;
