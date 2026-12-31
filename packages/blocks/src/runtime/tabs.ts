/**
 * Tabs: one panel shown at a time, arrow keys between tabs, and `#anchor`
 * opens the tab it names (or the one holding the element it names). Without
 * this the panels stand below each other, each with its heading.
 */

const PANEL = "qb-tabs-panel";

function parts(root: HTMLElement) {
  const kids = Array.from(root.children) as HTMLElement[];
  const bar = kids.find((el) => el.classList.contains("qb-tabs-bar"));
  const list = bar?.querySelector<HTMLElement>('[role="tablist"]') ?? null;
  return {
    list,
    tabs: list ? Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]')) : [],
    select: bar?.querySelector<HTMLSelectElement>("select") ?? null,
    panels: kids.filter((el) => el.classList.contains(PANEL)),
  };
}

/** Studio only: the open tab per node id. The editor rebuilds slot content when the block or its config changes, which would close it. */
const opened = new Map<string, number>();

function show(root: HTMLElement, index: number) {
  if (root.dataset.qbNode && root.ownerDocument.documentElement.hasAttribute("data-qb-canvas")) opened.set(root.dataset.qbNode, index);
  const { list, tabs, select, panels } = parts(root);
  tabs.forEach((tab, i) => {
    tab.setAttribute("aria-selected", String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  });
  panels.forEach((panel, i) => (panel.hidden = i !== index));
  if (select) select.value = String(index);
  root.dataset.live = "";
  const tab = tabs[index];
  // Only the row scrolls. scrollIntoView would move the page as well.
  if (list && tab && list.scrollWidth > list.clientWidth) list.scrollLeft += tab.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - tab.offsetWidth) / 2;
}

/** Opens every tab an element sits in, nested ones included. Returns the innermost Tabs when the element is itself a panel. */
function reveal(el: Element): HTMLElement | null {
  for (let panel = el.closest<HTMLElement>(`.${PANEL}`); panel; panel = panel.parentElement?.closest<HTMLElement>(`.${PANEL}`) ?? null) {
    const root = panel.parentElement!;
    if (panel.hidden || !("live" in root.dataset)) show(root, parts(root).panels.indexOf(panel));
  }
  return el.classList.contains(PANEL) ? el.parentElement : null;
}

/** Studio: a block picked in the outline may sit in a closed tab. */
export function revealTab(doc: Document, nodeId: string) {
  const el = doc.querySelector(`[data-puck-component="${CSS.escape(nodeId)}"]`);
  if (el) reveal(el);
}

function initial(root: HTMLElement): number {
  const { tabs } = parts(root);
  const kept = opened.get(root.dataset.qbNode ?? "");
  return kept !== undefined && kept < tabs.length ? kept : Math.max(0, tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true"));
}

/** Studio: puts freshly rendered Tabs back on the tab that was open. */
export function restoreTabs(doc: Document) {
  for (const root of doc.querySelectorAll<HTMLElement>(".qb-tabs:not([data-live])")) if (parts(root).list) show(root, initial(root));
}

/** `canvas`: leave the URL and the panels' tab order alone. */
export function startTabs(doc: Document, opts: { canvas?: boolean } = {}): () => void {
  const win = doc.defaultView;
  const roots = Array.from(doc.querySelectorAll<HTMLElement>(".qb-tabs"));
  if (!win || (!roots.length && opts.canvas)) return () => {};
  const off: (() => void)[] = [];
  const on = (target: EventTarget, type: string, fn: (e: never) => void) => {
    target.addEventListener(type, fn as EventListener);
    off.push(() => target.removeEventListener(type, fn as EventListener));
  };

  for (const root of roots) {
    const { list, tabs, select, panels } = parts(root);
    if (!list) continue;
    show(root, initial(root));
    if (!opts.canvas) panels.forEach((panel) => (panel.tabIndex = 0));

    const pick = (index: number) => {
      show(root, index);
      if (opts.canvas) return;
      const { panels } = parts(root);
      const hash = win.location.hash.slice(1);
      if (panels[index]?.hasAttribute("data-anchor")) win.history.replaceState(win.history.state, "", `#${panels[index].id}`);
      else if (hash && panels.some((p) => p.id === hash)) win.history.replaceState(win.history.state, "", win.location.pathname + win.location.search);
    };
    on(list, "click", (e: MouseEvent) => {
      const index = parts(root).tabs.indexOf((e.target as Element).closest<HTMLElement>('[role="tab"]')!);
      if (index >= 0) pick(index);
    });
    if (select) on(select, "change", () => pick(Number(select.value)));
    if (opts.canvas) continue;
    on(list, "keydown", (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const from = tabs.indexOf(e.target as HTMLElement);
      const last = tabs.length - 1;
      const to = { ArrowRight: from === last ? 0 : from + 1, ArrowLeft: from <= 0 ? last : from - 1, Home: 0, End: last }[e.key];
      if (from < 0 || to === undefined) return;
      e.preventDefault();
      pick(to);
      tabs[to]!.focus({ preventScroll: true });
    });
  }

  if (!opts.canvas) {
    // Puck's rich text sends every link to a new browser tab; one inside the page has to stay in it.
    // Changed on click, because the text may hydrate after this runs.
    on(doc, "click", (e: MouseEvent) => (e.target as Element).closest?.('.qb-prose a[href^="#"][target="_blank"]')?.removeAttribute("target"));
    const fromHash = () => {
      let id = win.location.hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {}
      const el = id ? doc.getElementById(id) : null;
      if (!el?.closest(`.${PANEL}`)) return;
      (reveal(el) ?? el).scrollIntoView();
    };
    on(win, "hashchange", fromHash);
    fromHash();
  }
  return () => off.forEach((stop) => stop());
}
