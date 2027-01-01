/**
 * Short messages over the page ("Copied"). One region per page, created on the
 * first message, in the top layer so an open menu never covers it. Its place
 * comes from `theme.frame.toast`, which the theme root carries as `data-toast`.
 */
const regions = new WeakMap<Document, HTMLElement>();

function regionOf(doc: Document): HTMLElement {
  const page = doc.querySelector<HTMLElement>("[data-theme]") ?? doc.body;
  // Under an open modal dialog the page is inert: a message there is neither seen nor announced.
  const host = Array.from(doc.querySelectorAll<HTMLElement>("dialog:modal")).at(-1) ?? page;
  const known = regions.get(doc);
  if (known?.isConnected) {
    if (known.parentElement !== host) {
      host.append(known);
      known.showPopover?.();
    }
    return known;
  }
  const region = doc.createElement("div");
  region.className = "qb-toasts";
  region.dataset.position = page.dataset.toast ?? "bottom-center";
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  region.setAttribute("popover", "manual");
  host.append(region);
  region.showPopover?.();
  regions.set(doc, region);
  return region;
}

/** Shows a message for a few seconds; a new one replaces it. */
export function showToast(doc: Document, message: string, duration = 4000): void {
  const win = doc.defaultView;
  if (!win) return;
  const region = regionOf(doc);
  const toast = doc.createElement("div");
  toast.className = "qb-toast";
  toast.textContent = message;
  // Screen readers only announce what changes in a region they already know.
  win.setTimeout(() => region.replaceChildren(toast), 50);
  win.setTimeout(() => toast.remove(), 50 + duration);
}
