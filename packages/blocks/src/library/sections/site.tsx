import { imgSource } from "../../core";
import { breakpointNames, breakpoints } from "@qubo/stylekit";
import type { CSSProperties } from "react";
import {
  cameFromSite, currentLink, defineSection, f, linkTarget, localHref, mapResponsive, resolveLink, resolveMedia, spaceStepNames, stepVars, SurfaceLayers, textOf,
  type BlockContext, type LinkValue, type Responsive,
} from "../../core";
import { IconGlyph } from "../icons";
import { CartCount } from "../cart";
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
type ListLook = { indicator: Indicator; separators: boolean; shadow: string; spacing: Responsive<string> };

function DesktopList({ links, mega, name, look, ctx }: { links: NavItem[]; mega: boolean; name: string; look: ListLook; ctx: BlockContext }) {
  const spaced = breakpointNames.some((bp) => (look.spacing[bp] ?? "auto") !== "auto");
  const styled = look.indicator !== "none";
  return (
    <ul
      className="qb-site-nav-list"
      data-indicator={styled ? look.indicator : undefined}
      data-separators={look.separators || undefined}
      data-spaced={spaced || undefined}
      style={spaced ? stepVars("nav-gap", mapResponsive(look.spacing, (s) => `var(--qb-gap-${s === "auto" ? "md" : s})`)) : undefined}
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
  width: f.responsive(
    f.group({
      v: f.number({ label: "Width", min: 1, max: 2000, default: 26 }),
      u: f.select(["px", "rem", "vw"], { label: "Unit", default: "rem" }),
    }),
    { label: "Width", description: "Left and right sheets. px and rem always leave a strip of the page visible." },
  ),
  radius: f.select([{ value: "auto", label: "Standard" }, "none", "sm", "md", "lg", "xl", { value: "custom", label: "Own size" }], {
    label: "Corners",
    default: "auto",
    description: "Rounds the side that faces the page.",
  }),
  radiusPx: f.number({ label: "Own corner size", unit: "px", min: 0, max: 80, default: 32 }),
  scheme: f.scheme({ label: "Color scheme" }),
  surface: f.preset("surface", { label: "Surface", description: "Theme surface painted over the sheet. With blur, a surface with a strong gradient replaces the sheet's own colour." }),
  blur: f.number({ label: "Blur the page behind", unit: "px", min: 0, max: 40, default: 0, description: "Makes the sheet slightly see-through." }),
  showLogo: f.toggle({ label: "Logo", default: true }),
  itemEntrance: f.select([{ value: "none", label: "None" }, { value: "stagger", label: "One after the other" }], { label: "Links come in", default: "none" }),
  activeStyle: f.select([{ value: "none", label: "None" }, { value: "pill", label: "Filled" }, { value: "underline", label: "Underlined" }], { label: "Current page", default: "none" }),
  footer: f.slot({ label: "Bottom of the menu", disallow: ["SiteHeader", "SiteFooter", "Nudge"] }),
};

type SheetWidth = { v: number; u: "px" | "rem" | "vw" };
const sheetWidth = ({ v, u }: SheetWidth) => (u === "vw" ? `${Math.min(v, 100)}vw` : `min(${v}${u}, 88vw)`);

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
  version: 3,
  migrate: {
    3: ({ sticky, ...props }) => ({ ...props, position: props.position ?? (sticky === true ? "sticky" : "static") }),
  },
  fields: {
    logo: f.media({ label: "Logo" }),
    logoDark: f.media({ label: "Logo on dark backgrounds", description: "Optional. Replaces the logo when the section sits on a dark scheme or the visitor uses dark mode." }),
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
    linkSpacing: f.responsive(f.select([{ value: "auto", label: "Standard" }, ...spaceStepNames], { label: "Space between links", default: "auto", group: "layout", display: "select" }), { label: "Space between links" }),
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
    ctaMobile: f.select(
      [
        { value: "hidden", label: "In the menu only" },
        { value: "icon", label: "Icon only" },
        { value: "full", label: "Icon and label" },
      ],
      { label: "Button on phones", default: "hidden", group: "layout", description: "Icon only needs a button icon." },
    ),
    ctaHideOnTarget: f.toggle({ label: "Hide the button on the page it opens", default: false }),
    sheet: f.group(sheetFields, { label: "Side sheet", group: "style", description: "Look of the menu when it is a side sheet. The bottom area shows in every menu." }),
  },
  render: (
    { logo, logoDark, name, links, pattern, menu, side, megaColumns, collapseAt, stacked, position, hideOnScroll, entrance, tone, indicator, separators, linkShadow, linkSpacing, showSearch, searchPlaceholder, showAccount, accountLabel, showCart, languageSwitch, modeSwitch, modeLabel, ctaLabel, ctaLink, ctaIcon, ctaStyle, ctaMobile, ctaHideOnTarget, sheet },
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
    const corner = sheet.radius === "custom" ? `${sheet.radiusPx}px` : sheet.radius === "auto" ? undefined : sheet.radius === "none" ? "0px" : `var(--qb-radius-${sheet.radius})`;
    const ctaHref = resolveLink(ctaLink, ctx.metadata);
    const phoneCta = ctaMobile === "icon" && !ctaIcon ? "full" : ctaMobile;
    const cta =
      ctaLabel && ctaLink?.value && !(ctaHideOnTarget && currentLink(ctaHref, ctx.metadata) === "page") ? (
        <a
          className="qb-button qb-site-cta"
          data-emphasis="primary"
          data-size="sm"
          data-button-style={ctaStyle || undefined}
          data-phone={phoneCta === "hidden" ? undefined : phoneCta}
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
        data-stacked={(stacked && (pattern === "bar" || pattern === "bar-mega")) || undefined}
        data-collapse={inline ? "auto" : "always"}
        data-collapse-at={ownStep}
        style={{ "--qb-mega-cols": megaColumns } as CSSProperties}
      >
        {entrance === "drop" && !still && !ctx.isEditing ? <script dangerouslySetInnerHTML={{ __html: headerEntranceScript }} /> : null}
        {ownStep ? <style dangerouslySetInnerHTML={{ __html: pattern === "sidebar" ? `${headerBarCss(ownStep)}\n${headerRailCss(ownStep)}` : headerBarCss(ownStep) }} /> : null}
        <Brand logo={logo} logoDark={logoDark} name={siteName} ctx={ctx} />
        {inline ? (
          <nav className="qb-site-nav" aria-label="Main">
            <DesktopList links={inBar} mega={pattern === "bar-mega"} name={`${menuId}-dd`} look={{ indicator, separators, shadow: linkShadow, spacing: linkSpacing }} ctx={ctx} />
            {indicator === "underline-slide" ? <span className="qb-site-nav-bar" aria-hidden="true" /> : null}
          </nav>
        ) : null}
        <div className="qb-site-actions">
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
          <button type="button" className="qb-site-icon qb-site-menu-toggle" popoverTarget={menuId} aria-label="Menu">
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
                  ...stepVars("sheet-w", mapResponsive(sheet.width as Responsive<SheetWidth>, sheetWidth)),
                  ...(corner ? { "--qb-sheet-radius": corner } : {}),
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
            {cta}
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
