/**
 * Element entrances (`.qb-enter`, `.qb-enter-items > *`) play from CSS as the page
 * paints. This holds the ones a visitor would miss, those off screen or behind the
 * intro or a page transition, and starts each when it comes into view. Without
 * the runtime they have all played, so nothing stays hidden.
 */
export function startEntrances(doc: Document): () => void {
  const win = doc.defaultView;
  const html = doc.documentElement;
  if (!win || !("IntersectionObserver" in win)) return () => {};
  const covered = () =>
    html.hasAttribute("data-qb-covered") ||
    (!html.hasAttribute("data-qb-intro-seen") && html.getAttribute("data-qb-intro-stage") !== "reveal" && doc.querySelector(".qb-intro-screen:not([data-contained])") !== null);

  const behind = covered();
  const held = new Map<Element, Animation[]>();
  for (const el of doc.querySelectorAll<HTMLElement>(".qb-enter, .qb-enter-items > *")) {
    const r = el.getBoundingClientRect();
    if (!behind && r.bottom > 0 && r.top < win.innerHeight) continue;
    // Restarted rather than rewound: on a slow page it may be over already.
    el.style.animationName = "none";
    el.getAnimations();
    el.style.animationName = "";
    const list = el.getAnimations().filter((a) => a.timeline === doc.timeline);
    if (!list.length) continue;
    list.forEach((a) => {
      a.pause();
      a.currentTime = 0;
    });
    held.set(el, list);
  }
  if (!held.size) return () => {};

  const play = (el: Element) => {
    held.get(el)?.forEach((a) => a.play());
    held.delete(el);
    io.unobserve(el);
  };
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        // An element taller than the screen may never show 15 percent of itself.
        if (e.isIntersecting && (e.intersectionRatio >= 0.15 || e.boundingClientRect.height > win.innerHeight)) play(e.target);
      }
    },
    { threshold: [0, 0.15] },
  );
  const watch = () => [...held.keys()].forEach((el) => io.observe(el));
  const mo = new MutationObserver(() => {
    if (covered()) return;
    mo.disconnect();
    watch();
  });
  if (behind) mo.observe(html, { attributes: true, attributeFilter: ["data-qb-covered", "data-qb-intro-seen", "data-qb-intro-stage"] });
  else watch();

  return () => {
    mo.disconnect();
    io.disconnect();
    held.forEach((list) => list.forEach((a) => a.play()));
    held.clear();
  };
}
