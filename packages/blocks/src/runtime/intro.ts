import type { Intro, Theme } from "@qubo/stylekit";

/**
 * Runs a staged intro (`introStaged` in the stylekit). The markup, the inline
 * script that opens it and the CSS live in `theme.tsx` and the stylekit base
 * CSS; this moves `data-stage` along and listens for what ends the opening:
 *
 *   media -> cover -> brand-exit -> reveal -> gone
 *
 * Without media the cover is the opening and holds. The plain intro needs none of this.
 */
export type IntroStage = "media" | "cover" | "brand-exit" | "reveal";

type Source = { src: string; type?: string; media?: string };
type Early = { at: number; hit?: boolean };

const WHEEL = 10;
const SWIPE = 30;
/** A video that must play to its end may stand still this long before the intro gives up on it. */
const STALL = 8000;
/** The Studio preview does not sit through a long opening. */
const PREVIEW_OPENING = 2500;
const HEADER = '.qb-section[data-block="SiteHeader"]';

const isStage = (v: string | undefined): v is IntroStage => v === "media" || v === "cover" || v === "brand-exit" || v === "reveal";

/** The sections on screen rise together, around the middle of the screen, as one page would. */
function rise(screen: HTMLElement, box: { top: number; width: number; height: number; left: number }, duration: number) {
  const win = screen.ownerDocument.defaultView!;
  for (const el of Array.from(screen.parentElement?.children ?? []) as HTMLElement[]) {
    if (el === screen || !el.animate || !el.getClientRects().length) continue;
    const { position } = win.getComputedStyle(el);
    if (position === "fixed" || position === "absolute") continue;
    const r = el.getBoundingClientRect();
    if (r.bottom <= box.top || r.top >= box.top + box.height) continue;
    const transformOrigin = `${box.left + box.width / 2 - r.left}px ${box.top + box.height / 2 - r.top}px`;
    el.animate(
      [
        { opacity: 0, transform: `translateY(${box.height * 0.1}px) scale(0.95)`, transformOrigin },
        { opacity: 1, transform: "none", transformOrigin },
      ],
      { duration, easing: "ease-out" },
    );
  }
}

type Run = {
  contained: boolean;
  /** Milliseconds the opening already ran before the runtime started. */
  elapsed: number;
  onStage: (stage: IntroStage | null) => void;
};

/** Plays the stages from where `data-stage` says. `end` leaves the opening, `finish` skips to the page. */
function play(screen: HTMLElement, i: Intro, run: Run) {
  const win = screen.ownerDocument.defaultView!;
  const bound = new AbortController();
  const { signal } = bound;
  const timers = new Set<number>();
  const after = (ms: number, fn: () => void) => void timers.add(win.setTimeout(fn, Math.max(0, ms)));
  const video = screen.querySelector("video");
  const opening = isStage(screen.dataset.stage) ? screen.dataset.stage : "cover";
  let stage: IntroStage | null = opening;
  let ending = opening !== "media" && opening !== "cover";

  const clear = () => {
    timers.forEach((t) => win.clearTimeout(t));
    timers.clear();
  };
  const finish = () => {
    if (!stage) return;
    stage = null;
    clear();
    bound.abort();
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    run.onStage(null);
  };
  const go = (next: IntroStage) => {
    clear();
    stage = next;
    screen.dataset.stage = next;
    run.onStage(next);
    if (next === "reveal" && i.contentEnter === "rise") {
      const box = run.contained ? screen.getBoundingClientRect() : { top: 0, left: 0, width: win.innerWidth, height: win.innerHeight };
      rise(screen, box, i.duration);
    }
    step(0);
  };
  const leave = () => go(i.stages.brandExit === "none" ? "reveal" : "brand-exit");
  /** Schedules what follows the current stage once it is no longer the opening. */
  const step = (elapsed: number) => {
    if (stage === "cover") after(i.stages.coverMs - elapsed, leave);
    else if (stage === "brand-exit") after(i.stages.brandExitMs, () => go("reveal"));
    else if (stage === "reveal") after(i.duration, finish);
  };
  const started = Date.now() - run.elapsed;
  const end = () => {
    if (ending || !stage) return;
    ending = true;
    clear();
    if (stage === "media") go("cover");
    else step(Date.now() - started);
  };

  if (ending) step(0);
  else {
    const timed = i.endOn.includes("timer");
    const touched = i.endOn.includes("interaction");
    const byVideo = i.endOn.includes("media-end") && Boolean(video?.dataset.sources && video.dataset.sources !== "[]");
    if (run.contained) after(Math.min(timed ? i.hold : PREVIEW_OPENING, PREVIEW_OPENING), end);
    // With nothing left that could end it, the timer does.
    else if (timed || (!touched && !byVideo)) after(i.hold - run.elapsed, end);
    else if (!touched && video) {
      let at = -1;
      let since = Date.now();
      const watch = () => {
        if (video.currentTime !== at) [at, since] = [video.currentTime, Date.now()];
        if (Date.now() - since >= STALL) end();
        else after(1000, watch);
      };
      watch();
    }

    if (video) {
      let failed: string[] = [];
      const pick = () => {
        const list = JSON.parse(video.dataset.sources ?? "[]") as Source[];
        return list.find((s) => !failed.includes(s.src) && (!s.media || win.matchMedia(s.media).matches) && (!s.type || video.canPlayType(s.type)));
      };
      const load = () => {
        const next = pick();
        if (!next) return !timed && !touched ? end() : undefined;
        if (video.getAttribute("src") === next.src) return;
        video.src = next.src;
        void video.play()?.catch((e: Error) => e.name === "NotAllowedError" && !timed && !touched && end());
      };
      const broken = () => {
        const src = video.getAttribute("src");
        if (stage !== "media" || !src) return;
        failed = [...failed, src];
        load();
      };
      video.muted = true;
      if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
      video.addEventListener("error", broken, { signal });
      if (byVideo) video.addEventListener("ended", end, { signal });
      win.matchMedia("(max-width: 639px)").addEventListener("change", () => stage === "media" && load(), { signal });
      if (video.error) broken();
      else load();
      if (byVideo && video.ended) end();
    }
  }
  return {
    signal,
    end,
    finish,
    stop: () => {
      clear();
      bound.abort();
    },
    get stage() {
      return stage;
    },
  };
}

/** Plays a rendered `<Intro contained />` once. Resolves when it is over; the screen then hides itself. */
export function previewIntro(screen: HTMLElement, theme: Pick<Theme, "motion">): Promise<void> {
  return new Promise((resolve) => {
    play(screen, theme.motion.intro, {
      contained: true,
      elapsed: 0,
      onStage: (stage) => {
        if (stage) return;
        screen.style.display = "none";
        resolve();
      },
    });
  });
}

/** Starts the page's staged intro when the inline script opened one. */
export function startIntro(doc: Document, i: Intro | undefined): () => void {
  const win = doc.defaultView;
  const html = doc.documentElement;
  const screen = doc.querySelector<HTMLElement>(".qb-intro-screen[data-staged]:not([data-contained])");
  if (!win || !i || !screen || !html.hasAttribute("data-qb-intro-stage")) return () => {};
  const early = (win as Window & { __quboIntro?: Early }).__quboIntro;
  screen.setAttribute("data-live", "");

  const run = play(screen, i, {
    contained: false,
    elapsed: early ? Date.now() - early.at : 0,
    onStage: (stage) => {
      if (stage) return html.setAttribute("data-qb-intro-stage", stage);
      if (screen.contains(doc.activeElement)) (doc.activeElement as HTMLElement).blur();
      html.removeAttribute("data-qb-intro-stage");
      html.setAttribute("data-qb-intro-seen", "");
      const header = doc.querySelector<HTMLElement>(HEADER);
      // A header with its own entrance starts it now, in CSS.
      if (header && !header.querySelector(".qb-site-header[data-entrance]")) header.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out" });
    },
  });
  const { signal } = run;
  const touched = i.endOn.includes("interaction");
  const waiting = () => run.stage !== null && run.stage !== "reveal";

  if (touched && early?.hit) run.end();

  win.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || !waiting()) return;
      if (e.cancelable) e.preventDefault();
      if (touched && Math.abs(e.deltaY) > WHEEL) run.end();
    },
    { passive: false, signal },
  );
  let from: number | null = null;
  win.addEventListener("touchstart", (e) => void (from = e.touches.length === 1 ? e.touches[0]!.clientY : null), { passive: true, signal });
  win.addEventListener(
    "touchmove",
    (e) => {
      if (from === null || e.touches.length !== 1 || !waiting()) return;
      if (e.cancelable) e.preventDefault();
      if (touched && Math.abs(e.touches[0]!.clientY - from) > SWIPE) run.end();
    },
    { passive: false, signal },
  );

  let tabbed = false;
  doc.addEventListener(
    "keydown",
    (e) => {
      tabbed = e.key === "Tab";
      if (e.key === "Escape") return run.end();
      if (!touched || tabbed || e.ctrlKey || e.metaKey || e.altKey || /^(Shift|Control|Alt|Meta|CapsLock)$/.test(e.key)) return;
      if ((e.key === "Enter" || e.key === " ") && (e.target as Element | null)?.closest?.("a, button")) return;
      run.end();
    },
    { signal },
  );
  // Tabbing past the quick links lands on the page underneath, which must then be visible.
  doc.addEventListener("focusin", (e) => tabbed && !screen.contains(e.target as Node) && run.finish(), { signal });

  screen.addEventListener(
    "click",
    (e) => {
      const a = (e.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!a) return touched ? run.end() : undefined;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.dataset.qbAction) return;
      const url = new URL(a.href, win.location.href);
      if (url.origin !== win.location.origin || url.pathname !== win.location.pathname || url.search !== win.location.search) return;
      // A link to this very page: the page is already here, under the intro.
      e.preventDefault();
      run.finish();
      if (url.hash) win.location.hash = url.hash;
    },
    { signal },
  );
  win.addEventListener("pageshow", (e) => e.persisted && run.finish(), { signal });
  return run.stop;
}
