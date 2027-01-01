/**
 * Small enhancements on top of the SiteHeader markup, which already works
 * without JavaScript (native popover + details):
 * - the circle reveal grows from the menu button that opened it;
 * - a link in the menu closes it first, so it never sits above a page cover;
 * - open dropdowns close on an outside click or Escape;
 * - a menu restored from the back/forward cache comes back closed;
 * - a bar whose links do not fit collapses to the menu button instead of
 *   running under the actions (the CSS breakpoint cannot know the link count);
 * - a header that stays can hide while the visitor scrolls down;
 * - the sliding underline follows the pointer and rests on the current page.
 */

import { headerFrom } from "../library/header-css";

/** Below this scroll position a header never hides; within `END` of the page's end it always shows. */
const HIDE_FROM = 70;
const END = 120;
/** Scrolling that stops for this long brings the header back. */
const IDLE = 180;

/** The sidebar pattern is a fixed rail from the width its CSS uses. */
const isRail = (header: HTMLElement, win: Window) => header.dataset.pattern === "sidebar" && win.innerWidth >= headerFrom(header.dataset.collapseAt);

type PopoverEl = HTMLElement & { hidePopover?: () => void };

const isOpen = (el: Element) => {
  try {
    return el.matches(":popover-open");
  } catch {
    return false;
  }
};

/** Hides the header on the way down, shows it on the way up, at both ends of the page and when scrolling stops. */
function startHide(header: HTMLElement, win: Window): () => void {
  const doc = header.ownerDocument;
  let last = win.scrollY;
  let frame = 0;
  let idle = 0;
  const show = () => header.removeAttribute("data-hidden");
  const busy = () => header.querySelector(".qb-site-dropdown[open]") !== null || Array.from(header.querySelectorAll(".qb-site-menu-panel")).some(isOpen);
  const update = () => {
    frame = 0;
    const y = win.scrollY;
    const step = y - last;
    if (Math.abs(step) < 2) return;
    last = y;
    const nearEnd = y + win.innerHeight >= doc.documentElement.scrollHeight - END;
    if (step > 0 && y > HIDE_FROM && !nearEnd && !busy() && !isRail(header, win)) header.setAttribute("data-hidden", "");
    else show();
  };
  const onScroll = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
    win.clearTimeout(idle);
    idle = win.setTimeout(show, IDLE);
  };
  win.addEventListener("scroll", onScroll, { passive: true });
  header.addEventListener("focusin", show);
  return () => {
    win.removeEventListener("scroll", onScroll);
    header.removeEventListener("focusin", show);
    win.cancelAnimationFrame(frame);
    win.clearTimeout(idle);
    show();
  };
}

/** One underline for the whole bar. It enters from the nearer end of the row and returns to the current page. */
function startBar(nav: HTMLElement, win: Window): () => void {
  const bar = nav.querySelector<HTMLElement>(".qb-site-nav-bar");
  const header = nav.closest<HTMLElement>(".qb-site-header");
  const links = Array.from(nav.querySelectorAll<HTMLElement>(".qb-site-nav-list > li > a, .qb-site-nav-list > li > details > summary"));
  if (!bar || !header || !links.length) return () => {};
  let on: HTMLElement | null = null;

  const put = (link: HTMLElement, width?: number, atEnd = false) => {
    const h = header.getBoundingClientRect();
    const r = link.getBoundingClientRect();
    // The drop entrance scales the header; undo it so the bar lands where the link rests.
    const k = h.width / header.offsetWidth || 1;
    const x = (r.left - h.left) / k + (atEnd ? r.width / k : 0);
    bar.style.translate = `${x.toFixed(1)}px ${((r.bottom - h.top) / k + 3).toFixed(1)}px`;
    bar.style.width = `${(width ?? r.width / k).toFixed(1)}px`;
  };
  const instantly = (fn: () => void) => {
    bar.style.transition = "none";
    fn();
    void bar.offsetWidth;
    bar.style.transition = "";
  };
  const move = (link: HTMLElement | null) => {
    if (link === on) return;
    if (!link) bar.removeAttribute("data-on");
    else {
      if (!on) instantly(() => put(link, 0, links.indexOf(link) * 2 > links.length - 1));
      put(link);
      bar.setAttribute("data-on", "");
    }
    on = link;
  };
  const current = () => links.find((l) => l.hasAttribute("aria-current")) ?? null;
  const rest = () => {
    const focused = doc.activeElement;
    move(links.find((l) => l === focused && l.matches(":focus-visible")) ?? current());
  };
  const doc = nav.ownerDocument;
  const owner = (e: Event) => links.find((l) => l.contains(e.target as Node | null));
  const onEnter = (e: Event) => {
    const link = owner(e);
    if (link) move(link);
  };
  const onFocusOut = () => win.requestAnimationFrame(rest);
  nav.addEventListener("pointerover", onEnter);
  nav.addEventListener("pointerleave", rest);
  nav.addEventListener("focusin", onEnter);
  nav.addEventListener("focusout", onFocusOut);
  nav.setAttribute("data-live", "");
  instantly(() => move(current()));
  const ro = "ResizeObserver" in win ? new ResizeObserver(() => on && instantly(() => put(on!))) : null;
  ro?.observe(header);
  links.forEach((l) => ro?.observe(l));
  return () => {
    ro?.disconnect();
    nav.removeEventListener("pointerover", onEnter);
    nav.removeEventListener("pointerleave", rest);
    nav.removeEventListener("focusin", onEnter);
    nav.removeEventListener("focusout", onFocusOut);
    nav.removeAttribute("data-live");
    bar.removeAttribute("data-on");
  };
}

/** Studio: menus left open, by id, so a re-render does not close them. */
const openInCanvas = new Set<string>();

function setCanvasMenu(panel: HTMLElement, open: boolean) {
  panel.toggleAttribute("data-canvas-open", open);
  if (open) openInCanvas.add(panel.id);
  else openInCanvas.delete(panel.id);
}

/** Studio: the menu button and the close button work without the popover (see the CSS for why it is not one). */
function startCanvasMenus(doc: Document): () => void {
  for (const panel of doc.querySelectorAll<HTMLElement>(".qb-site-menu-panel:not([popover])")) if (openInCanvas.has(panel.id)) setCanvasMenu(panel, true);
  const onClick = (e: MouseEvent) => {
    const button = (e.target as Element | null)?.closest?.(".qb-site-header [popovertarget]");
    const panel = button && doc.getElementById(button.getAttribute("popovertarget") ?? "");
    if (panel) setCanvasMenu(panel, !panel.hasAttribute("data-canvas-open"));
  };
  doc.addEventListener("click", onClick, true);
  return () => doc.removeEventListener("click", onClick, true);
}

/** Studio: a block picked in the outline may sit in the closed header menu. */
export function revealMenu(doc: Document, nodeId: string) {
  const panel = doc.querySelector(`[data-puck-component="${CSS.escape(nodeId)}"]`)?.closest<HTMLElement>(".qb-site-menu-panel");
  if (panel) setCanvasMenu(panel, true);
}

/** `canvas`: the Studio, where the header stays put. `still`: the visitor or the theme asked for no motion. */
export function startNav(doc: Document, opts: { canvas?: boolean; still?: boolean } = {}): () => void {
  const win = doc.defaultView;
  if (!win) return () => {};
  const panels = Array.from(doc.querySelectorAll<PopoverEl>(".qb-site-menu-panel[popover]"));
  const offs: (() => void)[] = [];

  for (const panel of panels) {
    const kind = panel.dataset.menu;
    // Only full-width panels sit at the viewport origin, so viewport coordinates
    // are panel coordinates. Sheets keep their corner origin from CSS.
    const onBefore = (e: Event) => {
      if ((e as ToggleEvent).newState !== "open" || (kind !== "fullscreen" && kind !== "drop")) return;
      const toggle = Array.from(doc.querySelectorAll<HTMLElement>(`[popovertarget="${panel.id}"]`)).find(
        (b) => !panel.contains(b) && b.getClientRects().length > 0,
      );
      if (!toggle) return;
      const r = toggle.getBoundingClientRect();
      panel.style.setProperty("--qb-nav-ox", `${Math.round(r.left + r.width / 2)}px`);
      panel.style.setProperty("--qb-nav-oy", `${Math.round(r.top + r.height / 2)}px`);
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (a && panel.contains(a) && isOpen(panel)) panel.hidePopover?.();
    };
    panel.addEventListener("beforetoggle", onBefore);
    panel.addEventListener("click", onClick);
    offs.push(() => {
      panel.removeEventListener("beforetoggle", onBefore);
      panel.removeEventListener("click", onClick);
    });
  }

  const headers = Array.from(doc.querySelectorAll<HTMLElement>('.qb-site-header[data-collapse="auto"]:not([data-pattern="sidebar"])'));
  if (headers.length && "ResizeObserver" in win) {
    const fit = (header: HTMLElement) => {
      const nav = header.querySelector<HTMLElement>(".qb-site-nav");
      if (!nav) return;
      const over = () => nav.getClientRects().length > 0 && nav.scrollWidth > nav.clientWidth + 1;
      // Stage one trades the search field for its icon; stage two collapses to the menu.
      header.removeAttribute("data-overflow");
      if (!over()) return;
      header.setAttribute("data-overflow", "compact");
      if (over()) header.setAttribute("data-overflow", "menu");
    };
    const ro = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target as HTMLElement)));
    headers.forEach((h) => ro.observe(h));
    offs.push(() => ro.disconnect());
  }

  if (opts.canvas) offs.push(startCanvasMenus(doc));
  if (!opts.canvas && !opts.still) {
    for (const h of doc.querySelectorAll<HTMLElement>(".qb-site-header[data-hide-on-scroll]")) offs.push(startHide(h, win));
    for (const bar of doc.querySelectorAll<HTMLElement>(".qb-site-nav-bar")) if (bar.parentElement) offs.push(startBar(bar.parentElement, win));
  }

  // Headers that stay publish their height, so pinned sections and heroes under an overlay can make room.
  const staying = doc.querySelector<HTMLElement>(".qb-site-header:is([data-sticky], [data-overlay])");
  const sticky = staying?.closest<HTMLElement>('.qb-section[data-block="SiteHeader"]');
  if (staying && sticky && "ResizeObserver" in win) {
    const root = doc.documentElement;
    const measure = () => root.style.setProperty("--qb-header-h", `${isRail(staying, win) ? 0 : sticky.offsetHeight}px`);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sticky);
    offs.push(() => {
      ro.disconnect();
      root.style.removeProperty("--qb-header-h");
    });
  }

  const openDropdowns = () => Array.from(doc.querySelectorAll<HTMLDetailsElement>(".qb-site-dropdown[open]"));
  const onDocClick = (e: MouseEvent) => {
    const target = e.target as Node | null;
    for (const d of openDropdowns()) if (!target || !d.contains(target)) d.open = false;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    for (const d of openDropdowns()) {
      const hadFocus = d.contains(doc.activeElement);
      d.open = false;
      if (hadFocus) d.querySelector<HTMLElement>("summary")?.focus();
    }
  };
  const onShow = (e: PageTransitionEvent) => {
    if (!e.persisted) return;
    panels.forEach((p) => isOpen(p) && p.hidePopover?.());
    openDropdowns().forEach((d) => (d.open = false));
  };
  doc.addEventListener("click", onDocClick);
  doc.addEventListener("keydown", onKey);
  win.addEventListener("pageshow", onShow);
  offs.push(() => {
    doc.removeEventListener("click", onDocClick);
    doc.removeEventListener("keydown", onKey);
    win.removeEventListener("pageshow", onShow);
  });
  return () => offs.forEach((o) => o());
}
