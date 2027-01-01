/**
 * Image clusters: tilt towards the pointer, and cards that swap places on a
 * timer or a click. The timer only runs while the cluster is on screen in a
 * visible tab. Without this, or with `still`, the cluster stands as rendered.
 */

/** Order in which cards walk around: four go clockwise around the square. */
const ring = (n: number) => (n === 4 ? [0, 1, 3, 2] : Array.from({ length: n }, (_, i) => i));

/** `places[card]` is the place a card stands on. */
export function nextPlaces(places: number[], mode: "cycle" | "shuffle", random: () => number = Math.random): number[] {
  const n = places.length;
  if (mode === "cycle") {
    const order = ring(n);
    return places.map((p) => order[(order.indexOf(p) + 1) % n]!);
  }
  const a = n === 3 ? 1 : Math.floor(random() * n);
  const b = (a + 1 + Math.floor(random() * (n - 1))) % n;
  return places.map((p) => (p === a ? b : p === b ? a : p));
}

function startTilt(root: HTMLElement, stage: HTMLElement): () => void {
  const [maxX = 0, maxY = 0] = (root.dataset.tiltMax ?? "").split(" ").map(Number);
  const set = (x: number, y: number) => {
    stage.style.setProperty("--qb-tilt-x", `${x.toFixed(2)}deg`);
    stage.style.setProperty("--qb-tilt-y", `${y.toFixed(2)}deg`);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = root.getBoundingClientRect();
    const at = (v: number, from: number, size: number) => Math.min(1, Math.max(-1, ((v - from) / size) * 2 - 1));
    set(-at(e.clientY, r.top, r.height) * maxX, at(e.clientX, r.left, r.width) * maxY);
  };
  const onLeave = () => set(0, 0);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", onLeave);
  return () => {
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerleave", onLeave);
  };
}

function startRotation(root: HTMLElement, stage: HTMLElement, win: Window & typeof globalThis): () => void {
  const doc = root.ownerDocument;
  const cards = Array.from(stage.children) as HTMLElement[];
  const mode = root.dataset.rotate === "shuffle" ? "shuffle" : "cycle";
  const interval = Number(root.dataset.interval) || 8000;
  const slots = cards.map((card) => Array.from(card.style).filter((p) => p.startsWith("--qb-slot-")).map((p) => [p, card.style.getPropertyValue(p)] as const));
  let places = cards.map((_, i) => i);
  let timer = 0;
  let onScreen = false;

  const schedule = () => {
    win.clearTimeout(timer);
    if (onScreen && !doc.hidden) timer = win.setTimeout(advance, interval);
  };
  const advance = () => {
    places = nextPlaces(places, mode);
    cards.forEach((card, i) => slots[places[i]!]!.forEach(([name, value]) => card.style.setProperty(name, value)));
    schedule();
  };
  const onClick = () => {
    if (!root.closest("a, button")) advance();
  };

  const io = new win.IntersectionObserver((entries) => {
    onScreen = entries.at(-1)!.isIntersecting;
    schedule();
  });
  io.observe(root);
  root.addEventListener("click", onClick);
  doc.addEventListener("visibilitychange", schedule);
  root.dataset.live = "";
  return () => {
    win.clearTimeout(timer);
    io.disconnect();
    root.removeEventListener("click", onClick);
    doc.removeEventListener("visibilitychange", schedule);
    delete root.dataset.live;
  };
}

export function startClusters(doc: Document, opts: { still?: boolean } = {}): () => void {
  const win = doc.defaultView;
  if (!win || opts.still) return () => {};
  const stops: (() => void)[] = [];
  for (const root of doc.querySelectorAll<HTMLElement>(".qb-cluster")) {
    const stage = root.firstElementChild as HTMLElement | null;
    if (!stage) continue;
    if (root.dataset.tilt === "pointer") stops.push(startTilt(root, stage));
    if (root.dataset.rotate) stops.push(startRotation(root, stage, win));
  }
  return () => stops.forEach((stop) => stop());
}
