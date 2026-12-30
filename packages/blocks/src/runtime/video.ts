/**
 * The Video block's players: they pause off screen and carry on when they come
 * back, the loading placeholder leaves once the video can play, and the minimal
 * controls are bound. Ambient loops are paused by `media.ts`.
 */

/**
 * Players we stopped because they were off screen. Only these resume; one the
 * visitor paused, or one that ended, stays put. Module level, so the studio
 * canvas can re-bind after an edit without forgetting them.
 */
const held = new WeakSet<HTMLVideoElement>();

const play = (v: HTMLVideoElement) => void v.play()?.catch(() => {});

function bindLoading(v: HTMLVideoElement, signal: AbortSignal) {
  const ready = () => v.setAttribute("data-ready", "");
  if (v.readyState >= v.HAVE_FUTURE_DATA || v.networkState === v.NETWORK_NO_SOURCE) return ready();
  v.addEventListener("canplay", ready, { signal });
  // Phones on data saving stop before `canplay` and wait for a tap, so the placeholder may not wait forever.
  v.addEventListener("suspend", () => setTimeout(ready, v.autoplay ? 3000 : 0), { signal });
  // A failed `<source>` fires on itself and does not bubble; the last one means nothing will play.
  v.addEventListener("error", (e) => (e.target === v || e.target === v.querySelector("source:last-of-type")) && ready(), { signal, capture: true });
}

function bindControls(v: HTMLVideoElement, signal: AbortSignal) {
  const ui = v.parentElement?.querySelector<HTMLElement>(":scope > .qb-video-ui");
  const toggle = ui?.querySelector<HTMLElement>(".qb-video-toggle");
  const mute = ui?.querySelector<HTMLElement>(".qb-video-mute");
  if (!ui || !toggle || !mute) return;
  const paint = () => {
    const stopped = v.paused || v.ended;
    ui.dataset.state = stopped ? "paused" : "playing";
    ui.dataset.muted = String(v.muted);
    toggle.setAttribute("aria-label", (stopped ? toggle.dataset.play : toggle.dataset.pause) ?? "");
    mute.setAttribute("aria-label", (v.muted ? mute.dataset.unmute : mute.dataset.mute) ?? "");
    ui.style.setProperty("--qb-video-progress", v.duration > 0 ? (v.currentTime / v.duration).toFixed(4) : "0");
  };
  for (const type of ["play", "pause", "ended", "timeupdate", "volumechange", "loadedmetadata"]) v.addEventListener(type, paint, { signal });
  toggle.addEventListener("click", () => (v.paused || v.ended ? play(v) : v.pause()), { signal });
  mute.addEventListener("click", () => (v.muted = !v.muted), { signal });
  paint();
}

export function startVideos(doc: Document): () => void {
  const win = doc.defaultView;
  const players = Array.from(doc.querySelectorAll<HTMLVideoElement>("video[data-player]"));
  const loading = doc.querySelectorAll<HTMLVideoElement>("video[data-loading]:not([data-ready])");
  if (!win || (!players.length && !loading.length)) return () => {};
  const bound = new AbortController();
  const { signal } = bound;

  // Reduced motion: nothing starts by itself, the controls still work.
  const motion = win.matchMedia?.("(prefers-reduced-motion: reduce)");
  const still = () => {
    if (!motion?.matches) return;
    for (const v of players) {
      if (!v.autoplay) continue;
      v.autoplay = false;
      held.delete(v);
      v.pause();
    }
  };
  still();
  motion?.addEventListener?.("change", still, { signal });

  loading.forEach((v) => bindLoading(v, signal));
  players.forEach((v) => bindControls(v, signal));

  let io: IntersectionObserver | undefined;
  if (typeof win.IntersectionObserver === "function") {
    io = new win.IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const v = e.target as HTMLVideoElement;
          if (e.isIntersecting) {
            if (held.delete(v)) play(v);
            continue;
          }
          if (doc.pictureInPictureElement === v) continue;
          // An autoplaying video still loading is stopped too, or it would start unseen later.
          const waiting = v.autoplay && !v.played.length;
          if (v.paused && !waiting) continue;
          held.add(v);
          v.pause();
        }
      },
      { rootMargin: "120px 0px" },
    );
    players.forEach((v) => io!.observe(v));
  }

  return () => {
    io?.disconnect();
    bound.abort();
  };
}
