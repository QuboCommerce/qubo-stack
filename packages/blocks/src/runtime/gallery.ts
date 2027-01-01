/**
 * Spotlight gallery: a thumbnail puts its picture in the frame, arrow keys walk
 * the row. Without this the first picture shows and every thumbnail is a link
 * to its file.
 */
export function startGalleries(doc: Document): () => void {
  const off: (() => void)[] = [];
  for (const root of doc.querySelectorAll<HTMLElement>(".qb-spotlight")) {
    const pictures = Array.from(root.querySelectorAll<HTMLElement>(":scope > .qb-spotlight-stage > li"));
    const row = root.querySelector<HTMLElement>(":scope > .qb-spotlight-thumbs");
    if (!row) continue;
    const thumbs = Array.from(row.querySelectorAll<HTMLAnchorElement>("a"));
    let wanted = 0;

    const show = async (index: number) => {
      wanted = index;
      thumbs.forEach((thumb, i) => (i === index ? thumb.setAttribute("aria-current", "true") : thumb.removeAttribute("aria-current")));
      const thumb = thumbs[index]!;
      // Only the row scrolls. scrollIntoView would move the page as well.
      if (row.scrollWidth > row.clientWidth) row.scrollLeft += thumb.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - thumb.offsetWidth) / 2;
      const img = pictures[index]!.querySelector("img");
      if (img) {
        img.loading = "eager";
        // The picture on show stays until the next one can be painted.
        await img.decode().catch(() => {});
      }
      if (wanted !== index) return;
      root.dataset.live = "";
      pictures.forEach((picture, i) => (picture.hidden = i !== index));
    };

    const onClick = (e: MouseEvent) => {
      const index = thumbs.indexOf((e.target as Element).closest("a")!);
      if (index < 0 || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      void show(index);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const from = thumbs.indexOf(e.target as HTMLAnchorElement);
      const last = thumbs.length - 1;
      const to = { ArrowRight: from === last ? 0 : from + 1, ArrowLeft: from <= 0 ? last : from - 1, Home: 0, End: last }[e.key];
      if (from < 0 || to === undefined) return;
      e.preventDefault();
      thumbs[to]!.focus({ preventScroll: true });
      void show(to);
    };
    row.addEventListener("click", onClick);
    row.addEventListener("keydown", onKey);
    off.push(() => {
      row.removeEventListener("click", onClick);
      row.removeEventListener("keydown", onKey);
    });
  }
  return () => off.forEach((stop) => stop());
}
