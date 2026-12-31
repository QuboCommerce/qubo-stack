import type { ConsentChoice } from "../core/context";
import { afterIntro, type ConsentApi } from "./consent";

/**
 * Shows `Nudge` blocks: a toast, banner, card, modal or sheet that comes up by
 * itself. Rules travel on the element as JSON, so the page is the same for
 * everyone and stays cacheable. One nudge at a time, never over the intro, an
 * arriving page transition, an unanswered cookie banner or another dialog.
 */

export type NudgeTrigger = "load" | "delay" | "idle" | "scroll" | "exit-intent" | "after-navigation";
export type NudgeConfig = {
  id: string;
  triggers: NudgeTrigger[];
  /** Milliseconds, for the `delay` trigger. */
  delay: number;
  /** Percentage of the page, for the `scroll` trigger. */
  scroll: number;
  pages: "all" | "include" | "exclude";
  paths: string[];
  display: "any" | "browser" | "standalone";
  device: "any" | "mobile" | "desktop";
  visitor: "any" | "new" | "returning";
  consent: "any" | ConsentChoice;
  /** Days before it may show again; 0 is every page view. */
  cooldown: number;
  /** Times one visitor sees it at most; 0 is no limit. */
  max: number;
  dismiss: "button" | "swipe" | "both";
  closeOnAction: boolean;
  /** Milliseconds until it leaves by itself; 0 is never. */
  hideAfter: number;
};

type Store = Pick<Storage, "getItem" | "setItem">;
const DAY = 24 * 60 * 60 * 1000;
/** A gap this long between two pages starts a new visit. */
const VISIT_GAP = 30 * 60 * 1000;
const VISITS_KEY = "qb-visits";
const keyOf = (id: string) => `qb-nudge:${id}`;

function readJson<T>(storage: Store, key: string): Partial<T> {
  const raw = storage.getItem(key);
  try {
    return (JSON.parse(raw ?? "null") as Partial<T> | null) ?? {};
  } catch {
    return {};
  }
}

type NudgeRecord = { n: number; t: number };
const limited = (c: NudgeConfig) => c.cooldown > 0 || c.max > 0;

function due(c: NudgeConfig, storage: Store | null, now: number): boolean {
  if (!limited(c)) return true;
  try {
    const { n = 0, t } = readJson<NudgeRecord>(storage!, keyOf(c.id));
    if (c.max > 0 && n >= c.max) return false;
    return t === undefined || t > now || now - t >= c.cooldown * DAY;
  } catch {
    return false;
  }
}

function record(c: NudgeConfig, storage: Store | null, now: number): void {
  if (!limited(c)) return;
  try {
    const { n = 0 } = readJson<NudgeRecord>(storage!, keyOf(c.id));
    storage!.setItem(keyOf(c.id), JSON.stringify({ n: n + 1, t: now } satisfies NudgeRecord));
  } catch {}
}

/**
 * The schedule of one page view. Triggers call `fire`, as often as they like;
 * `open` returns false when the nudge cannot appear after all.
 */
export function createNudges({ now, storage, open }: { now: () => number; storage: Store | null; open: (c: NudgeConfig) => boolean }) {
  const fired = new Set<string>();
  const queue: NudgeConfig[] = [];
  let isReady = false;
  let showing = false;
  const next = () => {
    while (isReady && !showing && queue.length) {
      const c = queue.shift()!;
      // Read again here: another tab may have shown it in the meantime.
      if (!due(c, storage, now())) continue;
      showing = open(c);
      if (showing) record(c, storage, now());
    }
  };
  return {
    due: (c: NudgeConfig) => due(c, storage, now()),
    fire(c: NudgeConfig) {
      if (fired.has(c.id)) return;
      fired.add(c.id);
      queue.push(c);
      next();
    },
    ready() {
      isReady = true;
      next();
    },
    hold() {
      isReady = false;
    },
    closed() {
      showing = false;
      next();
    },
  };
}

function plainPath(path: string): string {
  let out = path.split(/[?#]/)[0]!;
  try {
    out = decodeURI(out);
  } catch {}
  return out.replace(/\/+$/, "") || "/";
}

export function onPage(path: string, { pages, paths }: Pick<NudgeConfig, "pages" | "paths">): boolean {
  if (pages === "all") return true;
  return paths.some((p) => plainPath(p) === plainPath(path)) === (pages === "include");
}

/** Counts this page view and returns which visit it belongs to. */
export function countVisit(storage: Store, now: number): number {
  const { n = 0, t = -Infinity } = readJson<NudgeRecord>(storage, VISITS_KEY);
  const visit = n === 0 || now - t > VISIT_GAP ? n + 1 : n;
  storage.setItem(VISITS_KEY, JSON.stringify({ n: visit, t: now } satisfies NudgeRecord));
  return visit;
}

export type NudgeVisitor = { standalone: boolean; mobile: boolean; returning: () => boolean | null; agreed: (c: ConsentChoice) => boolean };

export function suits(c: NudgeConfig, v: NudgeVisitor): boolean {
  if (c.display !== "any" && (c.display === "standalone") !== v.standalone) return false;
  if (c.device !== "any" && (c.device === "mobile") !== v.mobile) return false;
  if (c.visitor !== "any" && v.returning() !== (c.visitor === "returning")) return false;
  return c.consent === "any" || v.agreed(c.consent);
}

/** Past this many pixels a swipe closes; less springs back. */
const SWIPE = 50;

/** Drags the nudge toward the edge it came from. Scrolling inside it keeps working until its end. */
function swipeable(el: HTMLElement, away: 1 | -1, close: () => void): () => void {
  let start: { x: number; y: number } | null = null;
  let dragged = 0;
  const atEnd = () => (away > 0 ? el.scrollTop <= 0 : el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
  const onStart = (e: TouchEvent) => {
    dragged = 0;
    start = e.touches.length === 1 && atEnd() ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null;
  };
  const onMove = (e: TouchEvent) => {
    if (!start || e.touches.length !== 1) return;
    const x = e.touches[0]!.clientX - start.x;
    const y = (e.touches[0]!.clientY - start.y) * away;
    if (!dragged) {
      if (Math.abs(x) < 6 && Math.abs(y) < 6) return;
      // The first direction decides: anything else is a scroll or a tap.
      if (y <= Math.abs(x)) return void (start = null);
    }
    if (e.cancelable) e.preventDefault();
    dragged = Math.max(1, y);
    el.dataset.dragging = "";
    el.style.translate = `0 ${dragged * away}px`;
  };
  const onEnd = (e: TouchEvent) => {
    if (!dragged) return;
    const far = e.type === "touchend" && dragged > SWIPE;
    dragged = 0;
    start = null;
    delete el.dataset.dragging;
    if (far) close();
    else el.style.translate = "";
  };
  el.addEventListener("touchstart", onStart, { passive: true });
  el.addEventListener("touchmove", onMove, { passive: false });
  el.addEventListener("touchend", onEnd);
  el.addEventListener("touchcancel", onEnd);
  return () => {
    el.removeEventListener("touchstart", onStart);
    el.removeEventListener("touchmove", onMove);
    el.removeEventListener("touchend", onEnd);
    el.removeEventListener("touchcancel", onEnd);
  };
}

const isModal = (el: HTMLElement) => el.dataset.form === "modal" || el.dataset.form === "sheet";

/** Opens the nudge and returns how to take it away without a goodbye, or null when it is hidden here. */
function show(el: HTMLDialogElement, c: NudgeConfig, closed: () => void): (() => void) | null {
  const win = el.ownerDocument.defaultView!;
  if (isModal(el)) el.showModal();
  else el.setAttribute("open", "");
  // Hidden on this device by its section or its own settings.
  if (!el.getClientRects().length) {
    el.close();
    return null;
  }
  // The dialog itself, so the first button does not look chosen.
  if (isModal(el)) {
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  const offs: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(type: K, run: (e: HTMLElementEventMap[K]) => void) => {
    el.addEventListener(type, run);
    offs.push(() => el.removeEventListener(type, run));
  };
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    offs.forEach((off) => off());
    el.close();
    delete el.dataset.leaving;
    el.style.translate = "";
  };
  const close = () => {
    if (over || el.dataset.leaving !== undefined) return;
    el.dataset.leaving = "";
    // A page in the background does not finish its animations.
    void Promise.race([Promise.allSettled(el.getAnimations().map((a) => a.finished)), new Promise((r) => win.setTimeout(r, 800))]).then(() => {
      if (over) return;
      end();
      closed();
    });
  };

  on("click", (e) => {
    const target = e.target as Element;
    if (target === el && isModal(el)) {
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      return;
    }
    if (target.closest("[data-qb-nudge-close]")) return close();
    // A form still has something to say after its button is pressed.
    if (c.closeOnAction && target.closest("a[href], button.qb-button") && !target.closest("form")) close();
  });
  on("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    close();
  });
  // The back gesture of a phone closes a modal through `cancel`, without a key.
  on("cancel", (e) => {
    if (e.target !== el) return;
    e.preventDefault();
    close();
  });
  if (c.dismiss !== "button") offs.push(swipeable(el, el.dataset.edge === "top" ? -1 : 1, close));

  if (c.hideAfter > 0) {
    let timer = 0;
    const wait = () => {
      win.clearTimeout(timer);
      timer = win.setTimeout(close, c.hideAfter);
    };
    const keep = () => win.clearTimeout(timer);
    // Nobody loses what they are reading or typing.
    const resume = () => (el.matches(":hover") || (!isModal(el) && el.contains(el.ownerDocument.activeElement)) ? undefined : wait());
    on("pointerenter", keep);
    on("pointerleave", resume);
    on("focusin", keep);
    on("focusout", () => void win.setTimeout(() => over || resume()));
    offs.push(keep);
    wait();
  }
  return end;
}

/** Calls `fire` at the first of the nudge's moments; the returned function forgets the rest. */
function arm(win: Window, c: NudgeConfig, uncovered: Promise<void>, fire: () => void): () => void {
  const doc = win.document;
  const offs: (() => void)[] = [];
  let off = false;
  const stop = () => {
    off = true;
    offs.forEach((f) => f());
  };
  const go = () => {
    if (off) return;
    stop();
    fire();
  };
  const later = (ms: number) => {
    const timer = win.setTimeout(go, ms);
    offs.push(() => win.clearTimeout(timer));
  };
  const onLoad = (run: () => void) => {
    if (doc.readyState === "complete") return run();
    win.addEventListener("load", run, { once: true });
    offs.push(() => win.removeEventListener("load", run));
  };
  const starts: Record<NudgeTrigger, () => void> = {
    load: () => onLoad(go),
    delay: () => later(c.delay),
    idle: () =>
      onLoad(() => {
        // Safari has no idle callback.
        if (typeof win.requestIdleCallback !== "function") return later(1200);
        const handle = win.requestIdleCallback(() => off || later(200), { timeout: 3000 });
        offs.push(() => win.cancelIdleCallback(handle));
      }),
    scroll: () => {
      const check = () => {
        const room = doc.documentElement.scrollHeight - win.innerHeight;
        if (room > 0 && (win.scrollY / room) * 100 >= c.scroll) go();
      };
      win.addEventListener("scroll", check, { passive: true });
      offs.push(() => win.removeEventListener("scroll", check));
      check();
    },
    "exit-intent": () => {
      const leave = (e: MouseEvent) => {
        if (!e.relatedTarget && e.clientY <= 0) go();
      };
      doc.addEventListener("mouseout", leave);
      offs.push(() => doc.removeEventListener("mouseout", leave));
    },
    "after-navigation": () => {
      let inside = false;
      try {
        inside = new URL(doc.referrer).origin === win.location.origin;
      } catch {}
      const [entry] = win.performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      if (inside && entry?.type !== "reload") void uncovered.then(() => off || later(150));
    },
  };
  for (const t of c.triggers) if (!off) starts[t]?.();
  return stop;
}

/** Resolves once the arriving page transition has left the page. */
function transitionGone(doc: Document, offs: (() => void)[]): Promise<void> {
  const cover = doc.querySelector(".qb-transition");
  if (!cover?.parentElement) return Promise.resolve();
  return new Promise((resolve) => {
    const gone = new MutationObserver(() => {
      if (cover.isConnected) return;
      gone.disconnect();
      resolve();
    });
    gone.observe(cover.parentElement!, { childList: true });
    offs.push(() => gone.disconnect());
  });
}

/** Must start after the cookie banner and page transitions: it waits for both. */
export function startNudges(doc: Document): () => void {
  const win = doc.defaultView;
  const found = Array.from(doc.querySelectorAll<HTMLDialogElement>("dialog[data-qb-nudge]"));
  if (!win || !found.length) return () => {};
  const consent = (win as Window & { qubo?: { consent?: ConsentApi } }).qubo?.consent;
  let storage: Storage | null = null;
  try {
    storage = win.localStorage;
  } catch {}

  const elements = new Map<string, HTMLDialogElement>();
  const configs: NudgeConfig[] = [];
  for (const el of found) {
    try {
      const c = JSON.parse(el.dataset.qbNudge!) as NudgeConfig;
      elements.set(c.id, el);
      configs.push(c);
    } catch {}
  }

  let visit: number | null = null;
  if (storage && configs.some((c) => c.visitor !== "any")) {
    try {
      visit = countVisit(storage, Date.now());
    } catch {}
  }
  const visitor = (): NudgeVisitor => ({
    standalone: win.matchMedia("(display-mode: standalone)").matches || (win.navigator as Navigator & { standalone?: boolean }).standalone === true,
    mobile: win.matchMedia("(max-width: 767px)").matches,
    returning: () => (visit === null ? null : visit > 1),
    // Without a cookie banner nothing on the site waits for an answer.
    agreed: (c) => !consent || consent.get()[c],
  });

  const offs: (() => void)[] = [];
  let takeAway: (() => void) | null = null;
  const nudges = createNudges({
    now: Date.now,
    storage,
    open(c) {
      const el = elements.get(c.id)!;
      if (!suits(c, visitor())) return false;
      takeAway = show(el, c, () => {
        takeAway = null;
        nudges.closed();
      });
      return takeAway !== null;
    },
  });

  // Another dialog (cookie choices, a menu, a zoomed photo) goes first.
  const dialogs = () => Array.from(doc.querySelectorAll("dialog:modal")).filter((d) => !d.hasAttribute("data-qb-nudge"));
  let waits = 2;
  const settle = () => {
    if (waits > 0) return;
    if (dialogs().length) nudges.hold();
    else nudges.ready();
  };
  const done = () => {
    waits--;
    settle();
  };
  const watch = new MutationObserver(settle);
  watch.observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: ["open"] });
  offs.push(() => watch.disconnect());

  const uncovered = transitionGone(doc, offs);
  let stopped = false;
  void uncovered.then(() => !stopped && offs.push(afterIntro(doc, done)));
  if (!consent || consent.get().decided) done();
  else {
    let answered = false;
    offs.push(
      consent.on((state) => {
        if (answered || !state.decided) return;
        answered = true;
        done();
      }),
    );
  }

  for (const c of configs) {
    if (!onPage(win.location.pathname, c) || !nudges.due(c)) continue;
    // Consent may still be given on this page; the rest is known now.
    if (!suits({ ...c, consent: "any" }, visitor())) continue;
    offs.push(arm(win, c, uncovered, () => nudges.fire(c)));
  }

  return () => {
    stopped = true;
    offs.forEach((off) => off());
    takeAway?.();
  };
}
