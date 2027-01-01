import { f } from "../core";

export type Size<U extends string = string> = { v: number; u: U };

/** A length with a unit of its own, for sizes the theme has no scale for. Per breakpoint. */
export const sizeField = <const U extends string>(
  units: readonly [U, ...U[]],
  { unit = units[0], ...value }: { label: string; default: number; unit?: U; min: number; max: number; step?: number },
  o: { group?: "layout" | "style"; description?: string } = {},
) =>
  f.responsive(
    f.group({
      v: f.number(value),
      u: f.select(units.map((u) => ({ value: u, label: u })), { label: "Unit", default: unit }),
    }),
    { label: value.label, ...o },
  );

export const sizeCss = ({ v, u }: Size) => `${v}${u}`;
