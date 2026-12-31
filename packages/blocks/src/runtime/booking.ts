/**
 * Booking widgets that a provider's script builds in place. The script is only
 * requested once a visitor may load it: straight away on a site without a
 * cookie banner, else when the consent gate around the widget opens. When the
 * gate closes again the widget goes. The editor never starts this.
 */

type Provider = {
  /** Marks the element for the provider's script; set at the last moment, so nothing else picks it up. */
  className: string;
  prepare(mount: HTMLElement, colors: { accent: string }): void;
  /** Runs on the frame the script adds. */
  dress?(frame: HTMLIFrameElement, background: string): void;
  /** Builds the marked widgets once the script is there; false when it is not. */
  scan(win: Window): boolean;
};

const providers: Record<string, Provider> = {
  salonized: {
    className: "salonized-booking",
    prepare(mount, { accent }) {
      mount.dataset.inline = "true";
      mount.dataset.color = accent;
      // The section's own height rules, so the provider sets none.
      mount.dataset.autoHeight = "true";
      mount.dataset.outline = "none";
      // Wider than any page: the script caps it at the width it is given.
      mount.dataset.width = "2000";
    },
    // The widget has dark text on a see-through page, and its script paints the frame white from an inline style.
    dress: (frame, background) => {
      if (isLight(background)) frame.style.setProperty("background-color", background, "important");
    },
    scan(win) {
      const loader = (win as Window & { szLoader?: { init?: () => void } }).szLoader;
      if (!loader?.init) return false;
      loader.init();
      return true;
    },
  },
};

/** Any CSS colour as `#rrggbb`, which is all the providers read. */
function hex(doc: Document, color: string): string {
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = 1;
  const paint = canvas.getContext("2d");
  if (!paint) return "#000000";
  paint.fillStyle = color;
  paint.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = paint.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

const isLight = (color: string) => [1, 3, 5].every((at) => parseInt(color.slice(at, at + 2), 16) > 200);

export function startBooking(doc: Document): () => void {
  const win = doc.defaultView;
  const mounts = Array.from(doc.querySelectorAll<HTMLElement>("[data-qb-booking]"));
  if (!win || !mounts.length) return () => {};
  const stop = new AbortController();
  const watchers: MutationObserver[] = [];

  const request = (src: string, provider: Provider) => {
    if (provider.scan(win)) return;
    // Already on its way: it builds every marked widget when it runs.
    if (doc.querySelector(`script[src="${src}"]`)) return;
    const script = doc.createElement("script");
    script.src = src;
    script.async = true;
    // Blocked or offline: the link stays, and the next consent or page tries again.
    script.addEventListener("error", () => script.remove());
    doc.head.append(script);
  };

  for (const mount of mounts) {
    const provider = providers[mount.dataset.qbBooking ?? ""];
    const src = mount.dataset.script;
    if (!provider || !src) continue;
    const gate = mount.closest<HTMLElement>("[data-qb-consent]");

    const open = () => {
      if (mount.classList.contains(provider.className)) return;
      provider.prepare(mount, { accent: hex(doc, win.getComputedStyle(mount).accentColor) });
      mount.classList.add(provider.className);
      request(src, provider);
    };
    const close = () => {
      mount.classList.remove(provider.className);
      mount.querySelectorAll("iframe").forEach((frame) => frame.remove());
      delete mount.dataset.loaded;
    };
    const sync = () => (gate && gate.dataset.state !== "ready" ? close() : open());

    if (provider.dress) {
      const frames = new MutationObserver(() => {
        const box = mount.closest(".qb-booking-frame") ?? mount;
        mount.querySelectorAll("iframe").forEach((frame) => provider.dress!(frame, hex(doc, win.getComputedStyle(box).backgroundColor)));
      });
      frames.observe(mount, { childList: true });
      watchers.push(frames);
    }
    if (gate) {
      const watcher = new MutationObserver(sync);
      watcher.observe(gate, { attributes: true, attributeFilter: ["data-state"] });
      watchers.push(watcher);
      gate.addEventListener(
        "click",
        (e) => {
          if (!(e.target as Element).closest("[data-qb-consent-allow]")) return;
          // The button is gone once the gate opens; carry on from the widget.
          win.setTimeout(() => {
            if (gate.dataset.state !== "ready") return;
            mount.tabIndex = -1;
            mount.focus({ preventScroll: true });
          });
        },
        { signal: stop.signal },
      );
    }
    sync();
  }

  return () => {
    stop.abort();
    watchers.forEach((w) => w.disconnect());
  };
}
