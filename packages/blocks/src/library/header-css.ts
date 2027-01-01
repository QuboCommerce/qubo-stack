import { breakpoints } from "@qubo/stylekit";

export const collapseSteps = ["sm", "md", "lg", "xl"] as const;
export type CollapseStep = (typeof collapseSteps)[number];

/** The width from which a header left on "auto" shows its full navigation. */
const AUTO = 901;

/** First width at which this header is a bar or a rail; below it the menu button takes over. */
export const headerFrom = (at?: string): number => (collapseSteps.includes(at as CollapseStep) ? breakpoints[at as CollapseStep] : AUTO);

// The block CSS covers every header on "auto" at no extra specificity; a header with its own step prints the same rules for itself.
const headerOf = (at?: CollapseStep) => (at ? `.qb-site-header[data-collapse-at="${at}"]` : ".qb-site-header:where(:not([data-collapse-at]))");

/** The navigation row on wide screens, the menu button on narrow ones. */
export function headerBarCss(at?: CollapseStep): string {
  const header = headerOf(at);
  const inside = at ? header : `:where(${header})`;
  const px = headerFrom(at);
  // Equal outer columns centre the links in the bar; a side that needs more than its share takes it, so nothing overlaps.
  return `@media (min-width: ${px}px) {
  ${header}[data-links-center]:not([data-pattern="sidebar"]) { display: grid; grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr); }
  ${header}[data-links-center]:not([data-pattern="sidebar"]) > .qb-site-brand { grid-column: 1; justify-self: start; }
  ${header}[data-links-center]:not([data-pattern="sidebar"]) > .qb-site-nav { grid-column: 2; }
  ${header}[data-links-center]:not([data-pattern="sidebar"]) > .qb-site-actions { grid-column: 3; justify-self: end; }
  ${header}[data-stacked] { flex-wrap: wrap; row-gap: var(--qb-gap-2xs); }
  ${header}[data-stacked] .qb-site-nav { order: 10; flex: 1 1 100%; border-top: var(--qb-border-width) solid var(--qb-border); padding-block: var(--qb-gap-2xs); }
  ${header}[data-stacked] .qb-site-nav-list { --qb-site-gap-std: var(--qb-gap-lg); }
  ${header}[data-stacked] .qb-site-actions { flex: 1; }
  ${header}[data-stacked] .qb-site-search { flex: 1; max-width: 28rem; margin-inline-end: auto; }
  ${header}[data-stacked] .qb-site-search input { width: 100%; }
  ${header}[data-stacked]:not([data-overflow]) .qb-site-search { display: flex; }
  ${header}[data-stacked]:not([data-overflow]) .qb-site-search-icon { display: none; }
}
@media (max-width: ${px - 1}px) {
  ${inside} .qb-site-nav { display: none; }
  ${inside} .qb-site-menu-toggle { display: inline-flex; }
}`;
}

/** The sidebar pattern: a fixed rail, with the page shifted beside it. */
export function headerRailCss(at?: CollapseStep): string {
  const header = headerOf(at);
  const px = headerFrom(at);
  return `@media (min-width: ${px}px) {
  [data-theme]:has(${header}[data-pattern="sidebar"]) { --qb-rail: 17rem; padding-inline-start: var(--qb-rail); }
  [data-theme]:has(${header}[data-pattern="sidebar"][data-side="right"]) { padding-inline: 0 var(--qb-rail); }
  .qb-section[data-block="SiteHeader"]:has(${header}[data-pattern="sidebar"]) {
    position: fixed; inset-block: 0; inset-inline-start: 0; width: var(--qb-rail); overflow-y: auto; overscroll-behavior: contain;
    background: var(--qb-background); border-inline-end: var(--qb-border-width) solid var(--qb-border);
  }
  .qb-section[data-block="SiteHeader"]:has(${header}[data-pattern="sidebar"][data-side="right"]) { inset-inline: auto 0; border-inline: var(--qb-border-width) solid var(--qb-border) 0; }
  ${header}[data-pattern="sidebar"] { flex-direction: column; align-items: stretch; gap: var(--qb-gap-lg); min-height: calc(100dvh - var(--qb-section-pt, 0px) - var(--qb-section-pb, 0px)); padding-block: var(--qb-gap-sm); }
  ${header}[data-pattern="sidebar"] .qb-site-nav { flex: 1; }
  ${header}[data-pattern="sidebar"] .qb-site-nav-list { flex-direction: column; align-items: stretch; white-space: normal; gap: 0.15em; }
  ${header}[data-pattern="sidebar"] .qb-site-nav-list[data-separators] > li { display: list-item; }
  ${header}[data-pattern="sidebar"] .qb-site-nav-list[data-separators] > li + li::before { content: none; }
  ${header}[data-pattern="sidebar"] .qb-site-nav-list[data-indicator] > li > a { width: fit-content; }
  ${header}[data-pattern="sidebar"] .qb-site-nav-list[data-indicator] > li a::after, ${header}[data-pattern="sidebar"] .qb-site-nav-list[data-indicator] > li > details > summary::after { bottom: 0; }
  ${header}[data-pattern="sidebar"] .qb-site-nav-list a, ${header}[data-pattern="sidebar"] .qb-site-dropdown > summary { display: flex; padding: 0.4em 0; }
  ${header}[data-pattern="sidebar"] .qb-site-dropdown > summary { justify-content: space-between; }
  ${header}[data-pattern="sidebar"] .qb-site-dropdown > ul { position: static; min-width: 0; box-shadow: none; border: 0; border-inline-start: var(--qb-border-width) solid var(--qb-border); border-radius: 0; background: none; color: inherit; padding: 0 0 0 var(--qb-gap-sm); margin-block-end: var(--qb-gap-2xs); }
  ${header}[data-pattern="sidebar"] .qb-site-actions { margin-inline-start: 0; flex-wrap: wrap; }
  ${header}[data-pattern="sidebar"] .qb-site-search { display: flex; width: 100%; }
  ${header}[data-pattern="sidebar"] .qb-site-search input { width: 100%; }
  ${header}[data-pattern="sidebar"] .qb-site-search-icon { display: none; }
  ${header}[data-pattern="sidebar"] .qb-site-actions > .qb-site-cta { order: -1; width: 100%; justify-content: center; }
}`;
}
