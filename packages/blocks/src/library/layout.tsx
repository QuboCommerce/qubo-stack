import type { CSSProperties } from "react";
import { defineBlock, f, hasOverrides, mapResponsive, nodeRoot, responsiveStyle, slotRoot, stepVars, SurfaceLayers, toResponsive, valueAt } from "../core";
import { entranceFields, entranceStyle } from "./entrance";
import { changeProps, cornersCss, cornersField, cornersFromStep, shadowFromName } from "./frame";
import { anchorSteps, cx, gap } from "./shared";

const directionField = f.select(
  [
    { value: "column", label: "Stack ↓" },
    { value: "row", label: "Row →" },
  ],
  { label: "Direction", default: "column", group: "layout" },
);

const maxWidths = { prose: "70ch", narrow: "44rem", content: "72rem" } as const;

/** Figma auto-layout: direction, gap, 9-point alignment, wrap. */
export const Stack = defineBlock({
  name: "Stack",
  kind: "layout",
  label: "Stack",
  description: "Arranges blocks vertically or horizontally with a consistent gap and alignment.",
  category: "layout",
  icon: "rows-3",
  fields: {
    items: f.slot({ label: "Items" }),
    direction: f.responsive(directionField, { label: "Direction" }),
    gap: f.responsive(f.step("space", { label: "Gap", default: "sm" })),
    align: f.responsive(f.anchor({ label: "Alignment", default: "top-left" })),
    wrap: f.toggle({ label: "Wrap", group: "layout" }),
    maxWidth: f.select(["none", ...(Object.keys(maxWidths) as (keyof typeof maxWidths)[])], { label: "Max width", default: "none", group: "layout" }),
    ...entranceFields,
  },
  version: 2,
  migrate: { 2: toResponsive("gap", "align") },
  render: ({ items: Items, direction, gap: g, align, wrap, maxWidth, ...own }, ctx) => {
    const enter = entranceStyle(own, ctx);
    const responsive = responsiveStyle({ gap: mapResponsive(g, gap), ...anchorSteps(align, direction) });
    const style = {
      ...stepVars("dir", direction),
      ...responsive.style,
      flexWrap: wrap ? "wrap" : undefined,
      ...(maxWidth !== "none" ? { maxWidth: maxWidths[maxWidth], marginInline: "auto", width: "100%" } : {}),
      ...enter.style,
    } as CSSProperties;
    return <Items {...slotRoot(ctx)} className={cx("qb-stack", responsive.className, enter.className)} style={style} />;
  },
});

export const Grid = defineBlock({
  name: "Grid",
  kind: "layout",
  label: "Grid",
  description: "Responsive grid; column count per breakpoint.",
  category: "layout",
  icon: "layout-grid",
  fields: {
    items: f.slot({ label: "Items" }),
    columns: f.responsive(f.number({ label: "Columns", min: 1, max: 6, default: 1 }), {
      label: "Columns",
      group: "layout",
      default: { base: 1, md: 2, lg: 3 },
    }),
    gap: f.responsive(f.step("space", { label: "Gap", default: "md" })),
    alignItems: f.select(["stretch", "start", "center", "end"], { label: "Vertical alignment", default: "stretch", group: "layout" }),
    itemEntrance: f.group(entranceFields, { label: "Entrance of each item", group: "style" }),
  },
  version: 2,
  migrate: { 2: toResponsive("gap") },
  render: ({ items: Items, columns, gap: g, alignItems, itemEntrance }, ctx) => {
    const enter = entranceStyle(itemEntrance, ctx, "items");
    const responsive = responsiveStyle({ gap: mapResponsive(g, gap) });
    const style = {
      ...stepVars("cols", columns),
      ...responsive.style,
      alignItems,
      ...enter.style,
    } as CSSProperties;
    return <Items {...slotRoot(ctx)} className={cx("qb-grid", responsive.className, enter.className)} style={style} />;
  },
});

const ratios = {
  "1:1": [1, 1],
  "2:1": [2, 1],
  "1:2": [1, 2],
  "3:2": [3, 2],
  "2:3": [2, 3],
} as const;

const stacked = "minmax(0, 1fr)";
const columnTemplate = (ratio: keyof typeof ratios) => ratios[ratio].map((n) => `${n}fr`).join(" ");

export const Columns = defineBlock({
  name: "Columns",
  kind: "layout",
  label: "Columns",
  description: "Two columns with a ratio; stacks on mobile.",
  category: "layout",
  icon: "columns-2",
  fields: {
    left: f.slot({ label: "Left" }),
    right: f.slot({ label: "Right" }),
    ratio: f.responsive(f.select(Object.keys(ratios) as (keyof typeof ratios)[], { label: "Ratio", default: "1:1", group: "layout" })),
    gap: f.responsive(f.step("space", { label: "Gap", default: "lg" })),
    alignItems: f.select(["start", "center", "end", "stretch"], { label: "Vertical alignment", default: "center", group: "layout" }),
    reverseOnMobile: f.toggle({ label: "Right column first on mobile", group: "layout" }),
    leftEntrance: f.group(entranceFields, { label: "Entrance of the left column", group: "style" }),
    rightEntrance: f.group(entranceFields, { label: "Entrance of the right column", group: "style" }),
  },
  version: 2,
  migrate: { 2: toResponsive("ratio", "gap") },
  render: ({ left: Left, right: Right, ratio, gap: g, alignItems, reverseOnMobile, leftEntrance, rightEntrance }, ctx) => {
    const leftEnter = entranceStyle(leftEntrance, ctx);
    const rightEnter = entranceStyle(rightEntrance, ctx);
    const [a, b] = ratios[ratio.base];
    const template = mapResponsive(ratio, columnTemplate);
    const responsive = responsiveStyle({
      gap: mapResponsive(g, gap),
      // Stacked below md whatever the ratio says.
      ...(hasOverrides(ratio) ? { columns: { ...template, base: stacked, sm: stacked, md: columnTemplate(valueAt(ratio, "md")) } } : {}),
    });
    return (
      <div
        {...nodeRoot(ctx)}
        className={cx("qb-columns", responsive.className)}
        data-reverse-mobile={reverseOnMobile || undefined}
        style={{ "--qb-col-a": `${a}fr`, "--qb-col-b": `${b}fr`, ...responsive.style, alignItems } as CSSProperties}
      >
        <Left className={cx("qb-column", leftEnter.className)} style={leftEnter.style} />
        <Right className={cx("qb-column", rightEnter.className)} style={rightEnter.style} />
      </div>
    );
  },
});

export const Container = defineBlock({
  name: "Container",
  kind: "layout",
  label: "Container",
  description: "Box with its own color scheme, padding, corners and border — a panel inside a section.",
  category: "layout",
  icon: "square-dashed",
  version: 2,
  migrate: { 2: changeProps({ radius: cornersFromStep, shadow: shadowFromName }) },
  fields: {
    content: f.slot({ label: "Content" }),
    scheme: f.scheme({ label: "Color scheme" }),
    surface: f.preset("surface", { label: "Surface", description: "Theme surface painted over the box colour: grain, spotlights, layered artwork.", group: "style" }),
    padding: f.responsive(f.step("space", { label: "Padding", default: "lg" }), { label: "Padding" }),
    radius: cornersField(),
    border: f.toggle({ label: "Border", group: "style" }),
    shadow: f.preset("shadow", { label: "Shadow" }),
    gap: f.step("space", { label: "Gap", default: "sm" }),
    maxWidth: f.select(["none", ...(Object.keys(maxWidths) as (keyof typeof maxWidths)[])], {
      label: "Max width",
      default: "none",
      group: "layout",
    }),
    ...entranceFields,
  },
  render: ({ content: Content, scheme, surface, padding, radius, border, shadow, gap: g, maxWidth, ...own }, ctx) => {
    const enter = entranceStyle(own, ctx);
    const corners = responsiveStyle({ corners: cornersCss(radius) });
    return (
      <div
        {...nodeRoot(ctx)}
        className={cx("qb-box", corners.className, enter.className)}
        data-scheme={scheme || undefined}
        data-border={border || undefined}
        data-surface-host={surface ? "" : undefined}
        style={
          {
            ...stepVars("box-p", mapResponsive(padding, gap)),
            ...corners.style,
            boxShadow: shadow ? `var(--qb-shadow-${shadow}, none)` : undefined,
            ...(maxWidth !== "none" ? { maxWidth: maxWidths[maxWidth], marginInline: "auto" } : {}),
            ...enter.style,
          } as CSSProperties
        }
      >
        <SurfaceLayers theme={ctx.metadata.theme} surface={surface} />
        <Content className="qb-stack" style={{ gap: gap(g) } as CSSProperties} />
      </div>
    );
  },
});

export const Spacer = defineBlock({
  name: "Spacer",
  kind: "layout",
  label: "Spacer",
  description: "Empty vertical space on the theme's spacing scale.",
  category: "layout",
  icon: "move-vertical",
  fields: {
    size: f.responsive(f.step("space", { label: "Size", default: "lg" }), { label: "Size" }),
  },
  render: ({ size }, ctx) => (
    <div
      {...nodeRoot(ctx)}
      aria-hidden="true"
      className="qb-spacer"
      style={stepVars("spacer", mapResponsive(size, gap))}
    />
  ),
});

export const Divider = defineBlock({
  name: "Divider",
  kind: "layout",
  label: "Divider",
  description: "A horizontal rule: line, dashed, dotted or a short accent bar.",
  category: "layout",
  icon: "minus",
  fields: {
    style: f.select(["line", "dashed", "dotted", "accent", "wave"], { label: "Style", default: "line", group: "style" }),
    spacing: f.step("space", { label: "Spacing", default: "md" }),
  },
  render: ({ style, spacing }, ctx) => (
    <hr {...nodeRoot(ctx)} className="qb-divider" data-style={style} style={{ marginBlock: gap(spacing) }} />
  ),
});

export const layoutBlocks = [Stack, Grid, Columns, Container, Spacer, Divider];
