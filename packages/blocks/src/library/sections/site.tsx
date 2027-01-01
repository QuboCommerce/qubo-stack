import { imgSource } from "../../core";
import { breakpointNames, breakpoints, lengthCss, type LengthValue } from "@qubo/stylekit";
import type { CSSProperties } from "react";
import {
  cameFromSite, currentLink, defineSection, f, linkTarget, localHref, mapResponsive, resolveLink, resolveMedia, spaceStepNames, stepVars, SurfaceLayers, textOf, toResponsive, valueAt,
  type BlockContext, type LinkValue, type Responsive,
} from "../../core";
import { InlineScript } from "../../inline-script";
import { IconGlyph } from "../icons";
import { CartCount } from "../cart";
import { typeSize, gap } from "../shared";
import { sizeCss, sizeField, type Size } from "../size";
import { collapseSteps, headerBarCss, headerRailCss, type CollapseStep } from "../header-css";

const has = (ctx: BlockContext, capability: string) =>
  (ctx.metadata.site?.capabilities as string[] | undefined)?.includes(capability) ?? true;

function NavLink({ label, link, ctx, shadow, sample }: { label: string; link: LinkValue; ctx: BlockContext; shadow?: string; sample?: boolean }) {
  const href = resolveLink(link, ctx.metadata);
  return (
    <a
      href={ctx.isEditing ? undefined : href}
      aria-current={sample ? "page" : currentLink(href, ctx.metadata)}
      data-text-shadow={shadow || undefined}
      {...linkTarget(link)}
    >
      {label}
    </a>
  );
}

function Brand({ logo, logoDark, name, ctx }: { logo: Parameters<typeof resolveMedia>[0]; logoDark?: Parameters<typeof resolveMedia>[0]; name: string; ctx: BlockContext }) {
  const media = resolveMedia(logo, ctx.metadata);
  const dark = media ? resolveMedia(logoDark ?? null, ctx.metadata) : null;
  return (
    <a className="qb-site-brand" href={ctx.isEditing ? undefined : localHref("/", ctx.metadata)} aria-label={name}>
      {media ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...imgSource(media.src, "320px", media.width)} alt={media.alt || name} data-on={dark ? "light" : undefined} />
          {dark ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...imgSource(dark.src, "320px", dark.width)} alt={dark.alt || media.alt || name} data-on="dark" />
          ) : null}
        </>
      ) : (
        <span>{name}</span>
      )}
    </a>
  );
}

const navItem = {
  label: f.text({ label: "Label", default: "Shop" }),
  link: f.link({ label: "Link", default: { kind: "collection", value: "all" } }),
  image: f.media({ label: "Feature image (mega menus)" }),
  children: f.list(
    {
      label: f.text({ label: "Label", default: "Link" }),
      link: f.link({ label: "Link" }),
      description: f.text({ label: "Short description (mega menus)", inline: false }),
    },
    { label: "Dropdown links", summary: "label", itemLabel: "Link", default: [] },
  ),
  showOn: f.select(
    [
      { value: "all", label: "Bar and menu" },
      { value: "bar", label: "Bar only" },
      { value: "menu", label: "Menu only" },
    ],
    { label: "Show in", default: "all", description: "The bar is the row of links on large screens, the menu opens from the menu button." },
  ),
  breakBefore: f.toggle({ label: "Line above it in the menu", default: false, description: "Starts a new group of links." }),
};

type NavItem = {
  label: string;
  link: LinkValue;
  image: Parameters<typeof resolveMedia>[0];
  children: { label: string; link: LinkValue; description: string }[];
  showOn: "all" | "bar" | "menu";
  breakBefore: boolean;
};

/** Studio canvas: no link is the current page there, so the first one shows what the setting looks like. */
const isSample = (ctx: BlockContext, i: number, styled: boolean) => ctx.isEditing && styled && i === 0;

/** A dropdown is current when its own link or one inside it is. */
const branchCurrent = (item: NavItem, ctx: BlockContext) =>
  [item, ...item.children].some((l) => currentLink(resolveLink(l.link, ctx.metadata), ctx.metadata)) ? "true" : undefined;

export const headerPatterns = ["bar", "bar-mega", "sidebar", "sheet", "fullscreen"] as const;
export type HeaderPattern = (typeof headerPatterns)[number];
export type MenuPanelKind = "drop" | "sheet" | "fullscreen";

/** The menu panel kind used below the breakpoint (or always, for menu-button patterns). */
export const menuPanelKind = (pattern: HeaderPattern, menu: MenuPanelKind): MenuPanelKind =>
  pattern === "sheet" || pattern === "fullscreen" ? pattern : menu;

const menuIdOf = (id: string) => `qb-menu-${(id || "site").replace(/[^\w-]/g, "")}`;

type Indicator = "none" | "underline" | "underline-slide";
type ListLook = { indicator: Indicator; separators: boolean; shadow: string; spacing: Responsive<LengthValue | null>; align: string; weight: string; size: Responsive<string> };

/** True when any step says something else than the setting's standard value. */
const differs = <T,>(value: Responsive<T>, standard: T) => breakpointNames.some((bp) => value[bp] !== undefined && value[bp] !== standard);

function DesktopList({ links, mega, name, look, ctx }: { links: NavItem[]; mega: boolean; name: string; look: ListLook; ctx: BlockContext }) {
  const spaced = differs(look.spacing, null);
  const sized = differs(look.size, "inherit");
  const styled = look.indicator !== "none";
  return (
    <ul
      className="qb-site-nav-list"
      data-indicator={styled ? look.indicator : undefined}
      data-separators={look.separators || undefined}
      data-spaced={spaced || undefined}
      data-align={look.align === "start" ? undefined : look.align}
      data-sized={sized || undefined}
      data-weight={look.weight === "inherit" ? undefined : look.weight}
      style={
        spaced || sized || look.weight !== "inherit"
          ? ({
              ...(spaced ? stepVars("nav-gap", mapResponsive(look.spacing, (v) => (v ? lengthCss(v, "gap") : gap("md")))) : {}),
              ...(sized ? stepVars("nav-size", mapResponsive(look.size, (s) => (s === "inherit" ? "inherit" : typeSize(s)))) : {}),
              ...(look.weight === "inherit" ? {} : { "--qb-nav-weight": look.weight }),
            } as CSSProperties)
          : undefined
      }
    >
      {links.map((item, i) => {
        if (!item.children.length) {
          return (
            <li key={i} className="qb-site-nav-item">
              <NavLink label={item.label} link={item.link} ctx={ctx} shadow={look.shadow} sample={isSample(ctx, i, styled)} />
            </li>
          );
        }
        const feature = mega ? resolveMedia(item.image, ctx.metadata) : null;
        return (
          <li key={i} className="qb-site-nav-item" data-mega={mega || undefined}>
            <details className="qb-site-dropdown" name={name}>
              <summary aria-current={isSample(ctx, i, styled) ? "true" : branchCurrent(item, ctx)} data-text-shadow={look.shadow || undefined}>
                {item.label} <IconGlyph name="chevron-down" size="0.9em" />
              </summary>
              {mega ? (
                <div className="qb-site-mega" data-feature={feature ? true : undefined}>
                  <ul>
                    {item.children.map((child, j) => (
                      <li key={j}>
                        <a href={ctx.isEditing ? undefined : resolveLink(child.link, ctx.metadata)} {...linkTarget(child.link)}>
                          <strong>{child.label}</strong>
                          {child.description ? <span>{child.description}</span> : null}
                        </a>
                      </li>
                    ))}
                  </ul>
                  <a className="qb-site-mega-all" href={ctx.isEditing ? undefined : resolveLink(item.link, ctx.metadata)} {...linkTarget(item.link)}>
                    {feature ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img {...imgSource(feature.src, "320px", feature.width)} alt={feature.alt} style={{ objectPosition: feature.objectPosition }} />
                    ) : null}
                    <span>
                      {item.label} <IconGlyph name="arrow-right" size="1em" />
                    </span>
                  </a>
                </div>
              ) : (
                <ul>
                  <li>
                    <NavLink label={item.label} link={item.link} ctx={ctx} />
                  </li>
                  {item.children.map((child, j) => (
                    <li key={j}>
                      <NavLink label={child.label} link={child.link} ctx={ctx} />
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function PanelList({ links, styled, ctx }: { links: NavItem[]; styled: boolean; ctx: BlockContext }) {
  return (
    <ul className="qb-site-panel-list">
      {links.map((item, i) => (
        <li key={i} data-break={(item.breakBefore && i > 0) || undefined} style={{ "--i": i } as CSSProperties}>
          {item.children.length ? (
            <details>
              <summary aria-current={isSample(ctx, i, styled) ? "true" : branchCurrent(item, ctx)}>
                {item.label} <IconGlyph name="chevron-down" size="0.8em" />
              </summary>
              <ul>
                <li>
                  <NavLink label={item.label} link={item.link} ctx={ctx} />
                </li>
                {item.children.map((child, j) => (
                  <li key={j}>
                    <NavLink label={child.label} link={child.link} ctx={ctx} />
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <NavLink label={item.label} link={item.link} ctx={ctx} sample={isSample(ctx, i, styled)} />
          )}
        </li>
      ))}
    </ul>
  );
}

const sheetFields = {
  width: sizeField(
    ["px", "rem", "vw"],
    { label: "Width", min: 1, max: 2000, default: 26, unit: "rem" },
    { description: "Left and right sheets. px and rem always leave a strip of the page visible." },
  ),
  radius: f.length("radius", { label: "Corners", empty: "Standard", description: "Rounds the side that faces the page." }),
  scheme: f.scheme({ label: "Color scheme" }),
  surface: f.preset("surface", { label: "Surface", description: "Theme surface painted over the sheet. With blur, a surface with a strong gradient replaces the sheet's own colour." }),
  blur: f.number({ label: "Blur the page behind", unit: "px", min: 0, max: 40, default: 0, description: "Makes the sheet slightly see-through." }),
  showLogo: f.toggle({ label: "Logo", default: true }),
  itemEntrance: f.select([{ value: "none", label: "None" }, { value: "stagger", label: "One after the other" }], { label: "Links come in", default: "none" }),
  activeStyle: f.select([{ value: "none", label: "None" }, { value: "pill", label: "Filled" }, { value: "underline", label: "Underlined" }], { label: "Current page", default: "none" }),
  footer: f.slot({ label: "Bottom of the menu", disallow: ["SiteHeader", "SiteFooter", "Nudge"] }),
};

const sheetWidth = (size: Size) => (size.u === "vw" ? `${Math.min(size.v, 100)}vw` : `min(${sizeCss(size)}, 88vw)`);

/**
 * How a blurred sheet is painted. Blur needs a see-through ground: a surface with
 * a gradient that covers enough brings its own, anything else (no surface, a faint
 * glow, grain) keeps a thinned sheet colour so the links stay readable.
 */
function sheetGround(surface: string, blur: number, ctx: BlockContext): "surface" | "glass" | undefined {
  if (!blur) return undefined;
  const surfaces = ctx.metadata.theme?.surfaces;
  const covers = surfaces?.presets.find((s) => s.id === surface)?.layers.some((l) => {
    const stops = (l.kind === "gradient" && surfaces.gradients.find((g) => g.id === l.gradient)?.stops) || [];
    return stops.length > 0 && l.opacity * (stops.reduce((sum, s) => sum + s.alpha, 0) / stops.length) >= 0.4;
  });
  return covers ? "surface" : "glass";
}

/** Migration: the space between links and the corners of the sheet each had a list of steps and, for "Own size", a number of its own. */
function headerLengths(old: Record<string, unknown>): Record<string, unknown> {
  const { linkSpacing, linkSpacingPx, sheet, ...props } = toResponsive("linkSpacing", "linkSpacingPx")(old) as Record<string, unknown> & {
    linkSpacing?: Responsive<string>;
    linkSpacingPx?: Responsive<number>;
    sheet?: { radius?: string; radiusPx?: number };
  };
  const length = (step: string, px = 32) => (step === "auto" ? null : step === "custom" ? { px } : { step });
  const own = linkSpacingPx ?? { base: 32 };
  const next: Record<string, unknown> = { ...props };
  if (linkSpacing)
    next.linkSpacing = Object.fromEntries(
      breakpointNames
        .filter((bp) => linkSpacing[bp] !== undefined || (own[bp] !== undefined && valueAt(linkSpacing, bp) === "custom"))
        .map((bp) => [bp, length(valueAt(linkSpacing, bp), valueAt(own, bp))]),
    );
  if (sheet) {
    const { radius, radiusPx, ...look } = sheet;
    next.sheet = { ...look, ...(radius === undefined ? {} : { radius: length(radius, radiusPx) }) };
  }
  return next;
}

/** What the block CSS does while these settings are left alone. */
const STANDARD = { logo: 40, bar: 48 };

const ctaIconSizes = { auto: "1.1em", sm: "16px", md: "20px", lg: "24px" };
type CtaIconSize = keyof typeof ctaIconSizes;

/** Runs before the header paints: the entrance plays on a first visit or a reload, not between pages of the site. */
const headerEntranceScript = `try{if(${cameFromSite})document.documentElement.setAttribute("data-qb-header-seen","")}catch(e){}`;

/**
 * Site-wide header (lives in the `header` section group). Five layouts share one
 * markup: inline links (`bar`, `bar-mega`), a vertical rail (`sidebar`) or a
 * menu button only (`sheet`, `fullscreen`). The menu panel is a native popover
 * opened by `popovertarget`, so it opens, closes and light-dismisses without
 * client JavaScript; enter and leave follow `theme.motion.nav` in CSS.
 */
export const SiteHeader = defineSection({
  name: "SiteHeader",
  label: "Site header",
  description: "Logo, main navigation as a bar, mega menu, sidebar, side sheet or fullscreen menu, and search, account and cart shortcuts.",
  category: "site",
  icon: "house",
  keywords: ["header", "navigation", "menu", "navbar", "logo", "mega menu", "sidebar", "drawer", "fullscreen"],
  chrome: { width: "wide", spacingTop: "xs", spacingBottom: "xs", entrance: "none" },
  version: 4,
  migrate: {
    3: ({ sticky, ...props }) => ({ ...props, position: props.position ?? (sticky === true ? "sticky" : "static") }),
    4: headerLengths,
  },
  fields: {
    logo: f.media({ label: "Logo" }),
    logoDark: f.media({ label: "Logo on dark backgrounds", description: "Optional. Replaces the logo when the section sits on a dark scheme or the visitor uses dark mode." }),
    logoHeight: f.responsive(f.number({ label: "Logo height", unit: "px", min: 12, max: 120, step: 0.5, default: STANDARD.logo, group: "style" }), { label: "Logo height", description: "In the bar and at the top of the menu." }),
    logoShift: f.responsive(
      f.group({
        x: f.number({ label: "Inwards", unit: "px", min: -60, max: 60, default: 0 }),
        y: f.number({ label: "Down", unit: "px", min: -60, max: 60, default: 0 }),
      }),
      { label: "Move the logo", group: "style", description: "Small corrections, for artwork with uneven space around it." },
    ),
    name: f.text({ label: "Site name (shown without a logo)", default: "My store", inline: false }),
    links: f.list(navItem, { label: "Navigation", summary: "label", itemLabel: "Menu item", default: [{}] }),
    pattern: f.select(
      [
        { value: "bar", label: "Bar with dropdowns" },
        { value: "bar-mega", label: "Bar with mega menus" },
        { value: "sidebar", label: "Sidebar" },
        { value: "sheet", label: "Menu button, side sheet" },
        { value: "fullscreen", label: "Menu button, fullscreen" },
      ],
      { label: "Layout", default: "bar", group: "layout", description: "How the navigation sits on large screens." },
    ),
    menu: f.select(
      [
        { value: "drop", label: "Drop down" },
        { value: "sheet", label: "Side sheet" },
        { value: "fullscreen", label: "Fullscreen" },
      ],
      { label: "Menu on small screens", default: "drop", group: "layout", description: "Used by the bar and sidebar layouts once the screen gets narrow." },
    ),
    collapseAt: f.select(
      [
        { value: "auto", label: "Standard" },
        ...collapseSteps.map((value) => ({ value, label: `${breakpoints[value]} px` })),
      ],
      { label: "Full navigation from", default: "auto", group: "layout", description: "Bar and sidebar layouts. Narrower screens get the menu button, and so does a bar whose links do not fit." },
    ),
    side: f.select(["right", "left", "top", "bottom"], { label: "Comes in from", default: "right", group: "layout", description: "Side of the sheet, fullscreen slide and sidebar (left or right)." }),
    megaColumns: f.number({ label: "Mega menu columns", min: 1, max: 4, default: 3, group: "layout" }),
    stacked: f.toggle({
      label: "Navigation on its own row",
      default: false,
      group: "layout",
      description: "Bar layouts only. Logo, search and actions on top, the menu below. Fits long menus on laptops.",
    }),
    position: f.select(
      [
        { value: "static", label: "Scrolls away" },
        { value: "sticky", label: "Stays at the top" },
        { value: "overlay", label: "Over the page" },
      ],
      { label: "Position", default: "static", group: "layout", description: "Over the page: see-through, stays at the top and the first section starts under it." },
    ),
    barHeight: f.responsive(f.number({ label: "Lowest height", unit: "px", min: 24, max: 160, default: STANDARD.bar, group: "layout" }), { label: "Lowest height", description: "Of the row itself, without the spacing above and below." }),
    sideSpacing: f.responsive(f.select([{ value: "auto", label: "Standard" }, ...spaceStepNames], { label: "Extra space at the sides", default: "auto", group: "layout", display: "select" }), { label: "Extra space at the sides" }),
    corners: f.select(["none", "sm", "md", "lg", "xl"], { label: "Bottom corners", default: "none", group: "style", description: "Rounds the lower edge of a header with a background." }),
    hideOnScroll: f.toggle({ label: "Hide while scrolling down", default: false, group: "layout", description: "For a header that stays. It comes back when scrolling up or stopping." }),
    entrance: f.select([{ value: "none", label: "None" }, { value: "drop", label: "Drop in" }], { label: "Header entrance", default: "none", group: "style", description: "Plays once when a visitor arrives, not between pages." }),
    tone: f.select(
      [
        { value: "auto", label: "From the color scheme" },
        { value: "light", label: "Light text" },
        { value: "dark", label: "Dark text" },
      ],
      { label: "Text colour", default: "auto", group: "style", description: "Text, icons and logo. A page can choose its own in the page settings." },
    ),
    indicator: f.select(
      [
        { value: "none", label: "None" },
        { value: "underline", label: "Underline" },
        { value: "underline-slide", label: "Sliding underline" },
      ],
      { label: "Current page in the bar", default: "none", group: "style" },
    ),
    separators: f.toggle({ label: "Lines between links", default: false, group: "style" }),
    linkShadow: f.preset("textShadow", { label: "Link shadow" }),
    linkSpacing: f.responsive(f.length("gap", { label: "Space between links", empty: "Standard", group: "layout" }), { label: "Space between links" }),
    linksAlign: f.select([{ value: "start", label: "Left" }, { value: "center", label: "Centre" }, { value: "center-bar", label: "Centre of the bar" }, { value: "end", label: "Right" }], { label: "Links sit", default: "start", group: "layout", description: "Within the room between the logo and the buttons. Centre of the bar ignores how wide those two are." }),
    linksShift: f.responsive(f.number({ label: "Move the links sideways", unit: "px", min: -200, max: 200, default: 0, group: "layout" }), { label: "Move the links sideways", description: "Evens out a logo and buttons of different widths." }),
    linkWeight: f.select([{ value: "inherit", label: "Standard" }, "400", "500", "600", "700"], { label: "Link weight", default: "inherit", group: "style" }),
    linkSize: f.responsive(
      f.select([{ value: "inherit", label: "Standard" }, { value: "-2", label: "Extra small" }, { value: "-1", label: "Small" }, { value: "0", label: "Body" }, { value: "1", label: "Lead" }, { value: "2", label: "Large" }], { label: "Link size", default: "inherit", group: "style", display: "select" }),
      { label: "Link size" },
    ),
    showSearch: f.toggle({ label: "Search", default: true }),
    searchPlaceholder: f.text({ label: "Search placeholder", default: "Search", inline: false }),
    showAccount: f.toggle({ label: "Account", default: true }),
    accountLabel: f.text({ label: "Account label (empty shows an icon only)", default: "", inline: false }),
    showCart: f.toggle({ label: "Cart", default: true }),
    languageSwitch: f.toggle({
      label: "Language switch",
      default: true,
      description: "Shows the site's published languages as links. Hidden while the site has one language.",
    }),
    modeSwitch: f.toggle({
      label: "Light and dark switch",
      default: false,
      description: "A sun and moon button. Shown only when the theme has both modes; the visitor's choice is remembered.",
    }),
    modeLabel: f.text({ label: "Switch label (screen readers)", default: "Light or dark", inline: false }),
    ctaLabel: f.text({ label: "Button label" }),
    ctaLink: f.link({ label: "Button link" }),
    ctaIcon: f.icon({ label: "Button icon" }),
    ctaStyle: f.buttonStyle({ label: "Button style" }),
    ctaSize: f.select(["sm", "md", "lg"], { label: "Button size", default: "sm", group: "style" }),
    ctaIconSize: f.responsive(f.select([{ value: "auto", label: "Standard" }, "sm", "md", "lg"], { label: "Button icon size", default: "auto", group: "style" }), { label: "Button icon size" }),
    ctaMobile: f.select(
      [
        { value: "hidden", label: "In the menu only" },
        { value: "icon", label: "Icon only" },
        { value: "full", label: "Icon and label" },
      ],
      { label: "Button on phones", default: "hidden", group: "layout", description: "Icon only needs a button icon." },
    ),
    ctaInMenu: f.toggle({ label: "Repeat the button in the menu", default: true }),
    ctaHideOnTarget: f.toggle({ label: "Hide the button on the page it opens", default: false }),
    menuButton: f.select([{ value: "plain", label: "Icon only" }, { value: "outline", label: "Outlined" }, { value: "filled", label: "Filled" }], { label: "Menu button", default: "plain", group: "style" }),
    menuButtonSize: f.select(["sm", "md", "lg"], { label: "Menu button size", default: "md", group: "style" }),
    actionsSpacing: f.select([{ value: "auto", label: "Standard" }, ...spaceStepNames], { label: "Space between buttons and icons", default: "auto", group: "layout", display: "select" }),
    sheet: f.group(sheetFields, { label: "Side sheet", group: "style", description: "Look of the menu when it is a side sheet. The bottom area shows in every menu." }),
  },
  render: (
    { logo, logoDark, name, links, pattern, menu, side, megaColumns, collapseAt, stacked, position, hideOnScroll, entrance, tone, indicator, separators, linkShadow, linkSpacing, linksAlign, linksShift, linkWeight, linkSize, logoHeight, logoShift, barHeight, sideSpacing, corners, menuButton, menuButtonSize, actionsSpacing, showSearch, searchPlaceholder, showAccount, accountLabel, showCart, languageSwitch, modeSwitch, modeLabel, ctaLabel, ctaLink, ctaIcon, ctaStyle, ctaSize, ctaIconSize, ctaMobile, ctaInMenu, ctaHideOnTarget, sheet },
    ctx,
  ) => {
    const locales = ctx.metadata.locales ?? [];
    const switcher =
      languageSwitch && locales.length > 1 ? (
        <nav className="qb-site-lang" aria-label="Language">
          {locales.map((l) => (
            <a key={l.locale} href={ctx.isEditing ? undefined : l.href} hrefLang={l.locale} lang={l.locale} aria-current={l.current ? "true" : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
      ) : null;
    const siteName = textOf(name) || ctx.metadata.site?.name || "";
    const items = links as NavItem[];
    const inBar = items.filter((l) => l.showOn !== "menu");
    const inMenu = items.filter((l) => l.showOn !== "bar");
    const inline = pattern === "bar" || pattern === "bar-mega" || pattern === "sidebar";
    const ownStep = inline && collapseAt !== "auto" ? (collapseAt as CollapseStep) : undefined;
    const panel = menuPanelKind(pattern, menu);
    const menuId = menuIdOf(ctx.id);
    const nav = ctx.metadata.theme?.motion.nav;
    const commerce = has(ctx, "commerce");
    const searchLabel = textOf(searchPlaceholder) || "Search";
    const still = ctx.metadata.theme?.motion.profile === "none";
    const stays = position === "sticky" || position === "overlay";
    const ink = ctx.metadata.headerTone ?? (tone === "auto" ? undefined : tone);
    const isSheet = panel === "sheet";
    const ground = isSheet ? sheetGround(sheet.surface, sheet.blur, ctx) : undefined;
    const ctaHref = resolveLink(ctaLink, ctx.metadata);
    const phoneCta = ctaMobile === "icon" && !ctaIcon ? "full" : ctaMobile;
    const ctaIcons = differs(ctaIconSize as Responsive<CtaIconSize>, "auto");
    const shifts = logoShift as Responsive<{ x: number; y: number }>;
    const set = {
      "logo-h": differs(logoHeight, STANDARD.logo) && mapResponsive(logoHeight, (n) => `${n}px`),
      "logo-x": breakpointNames.some((bp) => shifts[bp]?.x || shifts[bp]?.y) && mapResponsive(shifts, (s) => `${s.x}px`),
      "logo-y": breakpointNames.some((bp) => shifts[bp]?.x || shifts[bp]?.y) && mapResponsive(shifts, (s) => `${s.y}px`),
      "bar-h": differs(barHeight, STANDARD.bar) && mapResponsive(barHeight, (n) => `${n}px`),
      "bar-px": differs(sideSpacing, "auto") && mapResponsive(sideSpacing, (s) => (s === "auto" ? "0px" : gap(s))),
      "nav-x": differs(linksShift, 0) && mapResponsive(linksShift, (n) => `${n}px`),
    };
    const cta =
      ctaLabel && ctaLink?.value && !(ctaHideOnTarget && currentLink(ctaHref, ctx.metadata) === "page") ? (
        <a
          className="qb-button qb-site-cta"
          data-emphasis="primary"
          data-size={ctaSize}
          data-button-style={ctaStyle || undefined}
          data-phone={phoneCta === "hidden" ? undefined : phoneCta}
          data-icon-sized={ctaIcons || undefined}
          style={ctaIcons ? stepVars("cta-icon", mapResponsive(ctaIconSize as Responsive<CtaIconSize>, (s) => ctaIconSizes[s])) : undefined}
          href={ctx.isEditing ? undefined : ctaHref}
          {...linkTarget(ctaLink)}
        >
          {ctaIcon ? <IconGlyph name={ctaIcon} size="1.1em" /> : null}
          <span>{ctaLabel}</span>
        </a>
      ) : null;
    // A header rendered without the editor's slots (an old document) has the stored list here.
    const Footer = Array.isArray(sheet.footer) ? null : sheet.footer;
    return (
      <header
        className="qb-site-header"
        data-pattern={pattern}
        data-side={side}
        data-sticky={position === "sticky" || undefined}
        data-overlay={position === "overlay" || undefined}
        data-hide-on-scroll={(hideOnScroll && stays && !still) || undefined}
        data-entrance={entrance === "drop" && !still ? "drop" : undefined}
        data-tone={ink}
        data-page-tone={ctx.metadata.headerTone}
        data-stacked={(stacked && (pattern === "bar" || pattern === "bar-mega")) || undefined}
        data-collapse={inline ? "auto" : "always"}
        data-collapse-at={ownStep}
        data-logo-height={set["logo-h"] ? "" : undefined}
        data-logo-shift={set["logo-x"] ? "" : undefined}
        data-bar-height={set["bar-h"] ? "" : undefined}
        data-sides={set["bar-px"] ? "" : undefined}
        data-links-center={(linksAlign === "center-bar" && !stacked) || undefined}
        data-links-shift={set["nav-x"] ? "" : undefined}
        data-corners={corners === "none" ? undefined : corners}
        style={Object.assign({ "--qb-mega-cols": megaColumns }, ...Object.entries(set).map(([name, value]) => (value ? stepVars(name, value) : {}))) as CSSProperties}
      >
        {entrance === "drop" && !still && !ctx.isEditing ? <InlineScript code={headerEntranceScript} /> : null}
        {ownStep ? <style dangerouslySetInnerHTML={{ __html: pattern === "sidebar" ? `${headerBarCss(ownStep)}\n${headerRailCss(ownStep)}` : headerBarCss(ownStep) }} /> : null}
        <Brand logo={logo} logoDark={logoDark} name={siteName} ctx={ctx} />
        {inline ? (
          <nav className="qb-site-nav" aria-label="Main">
            <DesktopList links={inBar} mega={pattern === "bar-mega"} name={`${menuId}-dd`} look={{ indicator, separators, shadow: linkShadow, spacing: linkSpacing, align: linksAlign, weight: linkWeight, size: linkSize }} ctx={ctx} />
            {indicator === "underline-slide" ? <span className="qb-site-nav-bar" aria-hidden="true" /> : null}
          </nav>
        ) : null}
        <div className="qb-site-actions" data-gap={actionsSpacing === "auto" ? undefined : ""} style={actionsSpacing === "auto" ? undefined : ({ "--qb-actions-gap": gap(actionsSpacing) } as CSSProperties)}>
          {showSearch ? (
            <>
              <form className="qb-site-search" action={localHref("/search", ctx.metadata)} role="search">
                <IconGlyph name="search" size="1em" />
                <input type="search" name="q" placeholder={textOf(searchPlaceholder)} aria-label={searchLabel} />
              </form>
              <a className="qb-site-icon qb-site-search-icon" href={ctx.isEditing ? undefined : localHref("/search", ctx.metadata)} aria-label={searchLabel}>
                <IconGlyph name="search" size="1.25em" />
              </a>
            </>
          ) : null}
          {showAccount && has(ctx, "accounts") ? (
            textOf(accountLabel) ? (
              <a className="qb-button qb-site-account" data-emphasis="outline" data-size="sm" href={ctx.isEditing ? undefined : localHref("/account", ctx.metadata)}>
                <IconGlyph name="user" size="1.1em" />
                <span>{textOf(accountLabel)}</span>
              </a>
            ) : (
              <a className="qb-site-icon" href={ctx.isEditing ? undefined : localHref("/account", ctx.metadata)} aria-label="Account">
                <IconGlyph name="user" size="1.25em" />
              </a>
            )
          ) : null}
          {showCart && commerce ? (
            <a className="qb-site-icon" href={ctx.isEditing ? undefined : localHref("/cart", ctx.metadata)} aria-label="Cart">
              <IconGlyph name="shopping-bag" size="1.25em" />
              {ctx.metadata.site?.id && !ctx.isEditing ? <CartCount siteId={ctx.metadata.site.id} /> : null}
            </a>
          ) : null}
          {switcher}
          {modeSwitch && ctx.metadata.theme?.modeStrategy === "dual" ? (
            <button type="button" className="qb-site-icon qb-site-mode" data-qb-mode-toggle="" aria-label={textOf(modeLabel) || "Light or dark"}>
              <IconGlyph name="moon" size="1.2em" data-on="light" />
              <IconGlyph name="sun" size="1.2em" data-on="dark" />
            </button>
          ) : null}
          {cta}
          <button type="button" className="qb-site-icon qb-site-menu-toggle" data-look={menuButton === "plain" ? undefined : menuButton} data-size={menuButtonSize === "md" ? undefined : menuButtonSize} popoverTarget={menuId} aria-label="Menu">
            <IconGlyph name="menu" size="1.4em" />
          </button>
        </div>
        <div
          id={menuId}
          popover={ctx.isEditing ? undefined : "auto"}
          className="qb-site-menu-panel"
          data-menu={panel}
          data-side={panel === "drop" ? "top" : side}
          data-enter={nav?.enter ?? "slide"}
          data-exit={nav?.exit ?? "fade"}
          {...(isSheet
            ? {
                "data-scheme": sheet.scheme || undefined,
                "data-surface-host": sheet.surface ? "" : undefined,
                "data-ground": ground,
                "data-stagger": (sheet.itemEntrance === "stagger" && !still) || undefined,
                "data-active": sheet.activeStyle === "none" ? undefined : sheet.activeStyle,
                style: {
                  ...stepVars("sheet-w", mapResponsive(sheet.width, sheetWidth)),
                  ...(sheet.radius ? { "--qb-sheet-radius": lengthCss(sheet.radius, "radius") } : {}),
                  ...(sheet.blur ? { "--qb-sheet-blur": `${sheet.blur}px` } : {}),
                } as CSSProperties,
              }
            : {})}
        >
          {isSheet ? <SurfaceLayers theme={ctx.metadata.theme} surface={sheet.surface} /> : null}
          <div className="qb-site-menu-body">
            <div className="qb-site-menu-top">
              {isSheet && !sheet.showLogo ? null : <Brand logo={logo} logoDark={logoDark} name={siteName} ctx={ctx} />}
              <button type="button" className="qb-site-icon" popoverTarget={menuId} popoverTargetAction="hide" aria-label="Close menu">
                <IconGlyph name="x" size="1.4em" />
              </button>
            </div>
            <nav aria-label="Menu">
              <PanelList links={inMenu} styled={isSheet && sheet.activeStyle !== "none"} ctx={ctx} />
            </nav>
            {ctaInMenu ? cta : null}
            {Footer ? <Footer className="qb-site-menu-foot" /> : null}
          </div>
        </div>
      </header>
    );
  },
});

/** Site-wide footer (lives in the `footer` section group). */
export const SiteFooter = defineSection({
  name: "SiteFooter",
  label: "Site footer",
  description: "Brand blurb, link columns, contact details and the legal line.",
  category: "site",
  icon: "building",
  keywords: ["footer", "links", "contact", "legal", "copyright"],
  chrome: { width: "wide", spacingTop: "lg", spacingBottom: "md", entrance: "none" },
  fields: {
    logo: f.media({ label: "Logo" }),
    logoDark: f.media({ label: "Logo on dark backgrounds", description: "Optional. Replaces the logo when the section sits on a dark scheme or the visitor uses dark mode." }),
    name: f.text({ label: "Site name", default: "My store", inline: false }),
    blurb: f.text({ label: "Short description", multiline: true, default: "" }),
    columns: f.list(
      {
        title: f.text({ label: "Title", default: "Shop" }),
        links: f.list(
          { label: f.text({ label: "Label", default: "Link" }), link: f.link({ label: "Link" }) },
          { label: "Links", summary: "label", itemLabel: "Link", default: [{}] },
        ),
      },
      { label: "Columns", summary: "title", itemLabel: "Column", max: 4, default: [{}] },
    ),
    email: f.text({ label: "Email", translatable: false, inline: false }),
    phone: f.text({ label: "Phone", translatable: false, inline: false }),
    address: f.text({ label: "Address", multiline: true }),
    legal: f.text({ label: "Legal line ({year} and {site} are filled in)", default: "© {year} {site}. All rights reserved.", inline: false }),
  },
  render: ({ logo, logoDark, name, blurb, columns, email, phone, address, legal }, ctx) => {
    const siteName = textOf(name) || ctx.metadata.site?.name || "";
    const contact = email || phone || address;
    return (
      <footer className="qb-site-footer">
        <div className="qb-site-footer-grid">
          <div className="qb-site-footer-brand">
            <Brand logo={logo} logoDark={logoDark} name={siteName} ctx={ctx} />
            {blurb ? <p className="qb-small qb-muted">{blurb}</p> : null}
          </div>
          {columns.map((col, i) => (
            <div key={i}>
              <h2 className="qb-site-footer-title">{col.title}</h2>
              <ul>
                {col.links.map((l, j) => (
                  <li key={j}>
                    <NavLink label={l.label} link={l.link} ctx={ctx} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {contact ? (
            <address>
              {email ? (
                <a href={ctx.isEditing ? undefined : `mailto:${email}`}>
                  <IconGlyph name="mail" size="1em" /> {email}
                </a>
              ) : null}
              {phone ? (
                <a href={ctx.isEditing ? undefined : `tel:${phone.replace(/[^\d+]/g, "")}`}>
                  <IconGlyph name="phone" size="1em" /> {phone}
                </a>
              ) : null}
              {address ? (
                <span style={{ whiteSpace: "pre-line" }}>
                  <IconGlyph name="map-pin" size="1em" /> {address}
                </span>
              ) : null}
            </address>
          ) : null}
        </div>
        {legal ? (
          <p className="qb-site-legal qb-small qb-muted">
            {textOf(legal).replace("{year}", String(new Date().getFullYear())).replace("{site}", siteName)}
          </p>
        ) : null}
      </footer>
    );
  },
});

export const siteChromeSections = [SiteHeader, SiteFooter];
