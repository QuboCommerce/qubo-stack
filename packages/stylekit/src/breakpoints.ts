/**
 * Min-width in px where each step of a responsive value starts, mobile first.
 * The block CSS, the editor canvas and the field schema all read this list.
 */
export const breakpoints = { base: 0, sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 } as const;

export type Breakpoint = keyof typeof breakpoints;
export const breakpointNames = Object.keys(breakpoints) as Breakpoint[];

/** The breakpoint in effect at a viewport width. */
export const breakpointAt = (width: number): Breakpoint => breakpointNames.filter((b) => breakpoints[b] <= width).at(-1) ?? "base";

/** `css` once per breakpoint, each wrapped in its media query. Empty results are left out. */
export function perBreakpoint(css: (bp: Breakpoint) => string): string {
  return breakpointNames
    .map((bp) => {
      const rules = css(bp);
      return rules && breakpoints[bp] ? `@media (min-width: ${breakpoints[bp]}px) { ${rules} }` : rules;
    })
    .filter(Boolean)
    .join("\n");
}
