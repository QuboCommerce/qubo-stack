import { lengthCss, tokenVar, type LengthValue, type RadiusStep } from "@qubo/stylekit";
import type { CSSProperties } from "react";
import { f, mapResponsive, responsiveStyle, type Responsive } from "../core";

/** Corners of anything a page shows: a step of the theme or exact px, per breakpoint. */
export const cornersField = (step: RadiusStep = "lg", label = "Corners") => f.responsive(f.length("radius", { label, default: { step } }));
export type Corners = Responsive<LengthValue | null>;
export const cornersCss = (corners: Corners) => mapResponsive(corners, (v) => lengthCss(v ?? { step: "none" }, "radius"));

/** Corners, shadow and border of a picture or video frame. */
export const frameFields = ({ shadow = "" } = {}) => ({
  radius: cornersField(),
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

export type FrameValues = { radius: Corners; shadow: string; border: { width: number; color: string; opacity: number } };

/** Class and variables for an element that carries `qb-frame`. */
export function frameStyle({ radius, shadow, border }: FrameValues): { className: string; style: CSSProperties } {
  const corners = responsiveStyle({ radius: cornersCss(radius) });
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

type Props = Record<string, unknown>;

/** Block migration of single props. A prop a document does not have stays away. */
export const changeProps = (changes: Record<string, (value: unknown) => unknown>) => (props: Props): Props =>
  Object.fromEntries(Object.entries(props).map(([key, value]) => [key, changes[key] && value !== undefined ? changes[key](value) : value]));

/** Corners were the name of a step. */
export const cornersFromStep = (v: unknown) => (typeof v === "string" ? { base: { step: v } } : v);
/** No shadow was called `none`. */
export const shadowFromName = (v: unknown) => (v === "none" ? "" : v);

/** Block migration of `frameFields`: a border switch became a width. */
export const toFrame = changeProps({
  radius: cornersFromStep,
  shadow: shadowFromName,
  border: (v) => (typeof v === "boolean" ? { width: v ? 1 : 0, color: "", opacity: 100 } : v),
});

export const frameCss = /* css */ `
@property --qb-frame-shadow { syntax: "*"; inherits: false; }
.qb-frame { border-radius: var(--qb-frame-radius, 0); box-shadow: var(--qb-frame-shadow, none); }`;
