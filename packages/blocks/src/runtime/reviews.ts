/**
 * Reviews carousel: previous and next buttons over a row that already scrolls
 * and snaps by itself, and autoplay. Without this the row is swiped or
 * scrolled and the buttons stay hidden.
 */

/** Shortest pause between two moves, whatever the section says. */
const MIN_PAUSE = 2000;

/** Where a step scrolls to, given where every card starts; past either end it goes round. */
export function stepTarget(starts: number[], room: number, at: number, step: number): number {
  const stops = starts.map((start) => Math.min(start, room));
  const next = step > 0 ? stops.find((stop) => stop > at + 2) : stops.filter((stop) => stop < at - 2).at(-1);
  return next ?? (step > 0 ? 0 : room);
}

export function startReviews(doc: Document, opts: { still?: boolean } = {}): () => void {
  const win = doc.defaultView;
  if (!win) return () => {};
  const stop = new AbortController();
  const { signal } = stop;
  const hovers = win.matchMedia("(hover: hover)").matches;

  for (const root of doc.querySelectorAll<HTMLElement>(".qb-reviews")) {
    const rail = root.querySelector<HTMLElement>(".qb-rail");
    if (!rail) continue;
    const cards = Array.from(rail.children) as HTMLElement[];
    const rtl = win.getComputedStyle(rail).direction === "rtl";
    const edge = (card: HTMLElement) => (rtl ? -card.getBoundingClientRect().right : card.getBoundingClientRect().left);
    const room = () => rail.scrollWidth - rail.clientWidth;
    // While a move is under way the next step counts from where it is going.
    let goal: number | null = null;
    let settle = 0;
    let timer = 0;

    const move = (step: number) => {
      const starts = cards.map((card) => edge(card) - edge(cards[0]!));
      goal = stepTarget(starts, room(), goal ?? Math.abs(rail.scrollLeft), step);
      rail.scrollTo({ left: rtl ? -goal : goal, behavior: opts.still ? "auto" : "smooth" });
      win.clearTimeout(settle);
      settle = win.setTimeout(() => (goal = null), 700);
    };

    const pause = opts.still ? 0 : Number(root.dataset.autoplay) || 0;
    const wait = () => {
      win.clearTimeout(timer);
      if (pause) timer = win.setTimeout(tick, Math.max(MIN_PAUSE, pause));
    };
    const tick = () => {
      const box = rail.getBoundingClientRect();
      const seen = !doc.hidden && box.bottom > 0 && box.top < win.innerHeight;
      const held = (hovers && root.matches(":hover")) || root.querySelector(":focus-visible");
      if (seen && !held && room() > 1) move(1);
      wait();
    };

    root.addEventListener(
      "click",
      (e) => {
        const step = Number((e.target as Element).closest<HTMLElement>("[data-step]")?.dataset.step);
        if (!step) return;
        move(step);
        wait();
      },
      { signal },
    );
    // Swiping, leaving and tabbing away all give the full pause again.
    for (const type of ["pointerleave", "focusout"]) root.addEventListener(type, wait, { signal });
    rail.addEventListener("scroll", wait, { signal, passive: true });

    const fit = () => root.toggleAttribute("data-fits", room() <= 1);
    const sizes = new ResizeObserver(fit);
    sizes.observe(rail);
    root.dataset.live = "";
    fit();
    wait();
    signal.addEventListener("abort", () => {
      win.clearTimeout(timer);
      win.clearTimeout(settle);
      sizes.disconnect();
    });
  }
  return () => stop.abort();
}
