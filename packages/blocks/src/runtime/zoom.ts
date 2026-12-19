/**
 * Images marked `data-zoom` open large in a modal `<dialog>` over a darkened
 * page. The picture morphs from its place on the page into the dialog with a
 * view transition (a plain swap without support or under reduced motion). A
 * tap anywhere (the picture included), Escape or the back gesture closes it.
 */
const NAME = "qb-zoom";

type TransitionDoc = Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };

export function startZoom(doc: Document): () => void {
  const win = doc.defaultView;
  const images = Array.from(doc.querySelectorAll<HTMLImageElement>("img[data-zoom]"));
  if (!win || !images.length) return () => {};
  const host = doc.querySelector<HTMLElement>("[data-theme]") ?? doc.body;
  const reduced = () => !!win.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  for (const img of images) {
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.setAttribute("aria-haspopup", "dialog");
  }

  let dialog: HTMLDialogElement | null = null;
  let source: HTMLImageElement | null = null;

  const swap = (change: () => void): Promise<void> => {
    const start = (doc as TransitionDoc).startViewTransition;
    if (!start || reduced()) {
      change();
      return Promise.resolve();
    }
    return start.call(doc, change).finished.catch(() => {});
  };

  const close = () => {
    const d = dialog;
    if (!d) return;
    dialog = null;
    const big = d.querySelector("img");
    const from = source;
    swap(() => {
      if (big) big.style.viewTransitionName = "";
      if (from) from.style.viewTransitionName = NAME;
      d.close();
    }).then(() => {
      if (from) from.style.viewTransitionName = "";
      d.remove();
      from?.focus({ preventScroll: true });
    });
  };

  const open = async (img: HTMLImageElement) => {
    if (dialog) return;
    const d = doc.createElement("dialog");
    dialog = d;
    source = img;
    d.className = "qb-zoom";
    d.setAttribute("aria-label", img.alt || "Image");
    const big = doc.createElement("img");
    big.className = "qb-zoom-image";
    big.alt = img.alt;
    // Start from the file already on screen so the morph never waits on the
    // network, then let the srcset pick a sharper variant for the large size.
    big.src = img.currentSrc || img.src;
    if (img.naturalWidth && img.naturalHeight) big.style.setProperty("--qb-ratio", String(img.naturalWidth / img.naturalHeight));
    d.append(big);
    d.addEventListener("click", close);
    d.addEventListener("cancel", (e) => {
      e.preventDefault();
      close();
    });
    // Inside the image's scheme so the panel and glow take its colours.
    (img.closest<HTMLElement>("[data-scheme]") ?? host).append(d);
    await big.decode().catch(() => {});
    if (dialog !== d) return;
    img.style.viewTransitionName = NAME;
    await swap(() => {
      img.style.viewTransitionName = "";
      big.style.viewTransitionName = NAME;
      d.showModal();
    });
    if (img.srcset) {
      big.sizes = "(min-width: 1024px) 44rem, 88vw";
      big.srcset = img.srcset;
    }
  };

  const target = (e: Event) => {
    const el = e.target as Element | null;
    const img = el?.closest?.("img[data-zoom]");
    return img instanceof win.HTMLImageElement ? img : null;
  };
  const onClick = (e: MouseEvent) => {
    const img = target(e);
    if (!img) return;
    e.preventDefault();
    void open(img);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const img = target(e);
    if (!img) return;
    e.preventDefault();
    void open(img);
  };
  doc.addEventListener("click", onClick);
  doc.addEventListener("keydown", onKey);
  return () => {
    doc.removeEventListener("click", onClick);
    doc.removeEventListener("keydown", onKey);
    dialog?.remove();
    dialog = null;
  };
}
