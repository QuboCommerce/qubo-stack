/** localStorage key holding a visitor's own light/dark choice. */
export const MODE_KEY = "qb-mode";

type Doc = Document & { startViewTransition?: (cb: () => void) => unknown };

/**
 * The header's light/dark button: flips `data-mode` on the theme root and
 * remembers the choice. The theme root's inline script applies it on the next
 * page before first paint. A view transition cross-fades the swap when the
 * browser has one and the visitor allows motion.
 */
export function startModeToggle(doc: Document): () => void {
  const win = doc.defaultView;
  if (!win) return () => undefined;
  const current = (root: HTMLElement) =>
    root.dataset.mode === "system" ? (win.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : root.dataset.mode;
  const sync = () =>
    doc.querySelectorAll<HTMLElement>("[data-qb-mode-toggle]").forEach((btn) => {
      const root = btn.closest<HTMLElement>("[data-theme][data-mode]");
      if (root) btn.setAttribute("aria-pressed", String(current(root) === "dark"));
    });
  const onClick = (e: Event) => {
    const btn = (e.target as Element | null)?.closest?.("[data-qb-mode-toggle]");
    const root = btn?.closest<HTMLElement>("[data-theme][data-mode]");
    if (!root) return;
    const next = current(root) === "dark" ? "light" : "dark";
    const apply = () => {
      root.dataset.mode = next;
      sync();
    };
    const d = doc as Doc;
    if (d.startViewTransition && !win.matchMedia("(prefers-reduced-motion: reduce)").matches) d.startViewTransition(apply);
    else apply();
    try {
      win.localStorage.setItem(MODE_KEY, next);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
  };
  sync();
  doc.addEventListener("click", onClick);
  return () => doc.removeEventListener("click", onClick);
}
