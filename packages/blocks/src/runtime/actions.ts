import type { LinkAction } from "../core/fields";
import { showToast } from "./toast";

/**
 * The action bus. Markup asks for something with `data-qb-action="<name>"` (and
 * `data-qb-action-arg`); features answer by registering a handler, before or
 * after the runtime starts. The names with a handler are listed on <html> as
 * `data-qb-actions`, and CSS hides every trigger whose name is missing there.
 */

export type ActionCall = { trigger: HTMLElement; arg: string; doc: Document; win: Window };
/** Return false to let the link go to its href instead. */
export type ActionHandler = (call: ActionCall) => void | false;

const buses = new WeakMap<Document, Map<string, ActionHandler[]>>();

function busOf(doc: Document) {
  let bus = buses.get(doc);
  if (!bus) buses.set(doc, (bus = new Map()));
  return bus;
}

function publish(doc: Document) {
  const names = [...busOf(doc)].filter(([, list]) => list.length).map(([name]) => name);
  if (names.length) doc.documentElement.dataset.qbActions = names.join(" ");
  else delete doc.documentElement.dataset.qbActions;
}

/** Answers an action on this page until the returned function is called. The latest registration wins. */
export function registerAction(doc: Document, name: LinkAction, handler: ActionHandler): () => void {
  const bus = busOf(doc);
  bus.set(name, [...(bus.get(name) ?? []), handler]);
  publish(doc);
  return () => {
    bus.set(name, (bus.get(name) ?? []).filter((h) => h !== handler));
    publish(doc);
  };
}

const words = {
  en: { copied: "Copied", linkCopied: "Link copied", failed: "Could not copy" },
  fr: { copied: "Copié", linkCopied: "Lien copié", failed: "La copie a échoué" },
  nl: { copied: "Gekopieerd", linkCopied: "Link gekopieerd", failed: "Kopiëren is mislukt" },
};
const wordsOf = (doc: Document) => words[doc.documentElement.lang.slice(0, 2).toLowerCase() as keyof typeof words] ?? words.en;

async function writeText({ doc, win }: ActionCall, text: string): Promise<boolean> {
  try {
    await win.navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No clipboard API (plain http) or no permission: `execCommand` still works from a click.
    const area = doc.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    const focused = doc.activeElement as HTMLElement | null;
    doc.body.append(area);
    area.select();
    const done = doc.execCommand("copy");
    area.remove();
    focused?.focus({ preventScroll: true });
    return done;
  }
}

async function copy(call: ActionCall, text: string, message: "copied" | "linkCopied") {
  const done = await writeText(call, text);
  showToast(call.doc, wordsOf(call.doc)[done ? message : "failed"]);
}

const pageUrl = ({ win }: ActionCall, arg: string) => (arg ? new URL(arg, win.location.href).href : win.location.href);

async function share(call: ActionCall) {
  const url = pageUrl(call, call.arg);
  const { navigator } = call.win;
  if (typeof navigator.share === "function") {
    try {
      return await navigator.share(call.arg ? { url } : { title: call.doc.title, url });
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
  }
  await copy(call, url, "linkCopied");
}

function back({ doc, win }: ActionCall): void | false {
  let inside = false;
  try {
    inside = Boolean(doc.referrer) && new URL(doc.referrer).origin === win.location.origin;
  } catch {}
  // Arrived from elsewhere: "back" would leave the site, so the link leads home.
  if (!inside || win.history.length < 2) return false;
  win.history.back();
}

/** The maps app of this device, or null where the web map is the better answer. */
export function mapsApp(address: string, nav: Pick<Navigator, "userAgent" | "maxTouchPoints">): { app: string; web: string } | null {
  const q = encodeURIComponent(address);
  // iPadOS presents itself as a Mac with a touch screen.
  if (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1))
    return { app: `maps://?q=${q}`, web: `https://maps.apple.com/?q=${q}` };
  if (/Android/.test(nav.userAgent)) return { app: `geo:0,0?q=${q}`, web: `https://www.google.com/maps/search/?api=1&query=${q}` };
  return null;
}

/** How long an app may take to come forward before the web map opens instead. */
const APP_WAIT = 1200;

function openMaps(win: Window, { app, web }: { app: string; web: string }) {
  const doc = win.document;
  const stop = () => {
    win.clearTimeout(timer);
    win.removeEventListener("blur", stop);
    win.removeEventListener("pagehide", stop);
    doc.removeEventListener("visibilitychange", stop);
  };
  const timer = win.setTimeout(() => {
    stop();
    win.location.assign(web);
  }, APP_WAIT);
  win.addEventListener("blur", stop);
  win.addEventListener("pagehide", stop);
  doc.addEventListener("visibilitychange", stop);
  win.location.assign(app);
}

/** Shows `ScrollTop` once the page has moved one screen down. */
function startScrolled(doc: Document, win: Window): () => void {
  if (!doc.querySelector(".qb-scroll-top")) return () => {};
  const root = doc.documentElement;
  const update = () => root.toggleAttribute("data-qb-scrolled", win.scrollY > win.innerHeight);
  update();
  win.addEventListener("scroll", update, { passive: true });
  win.addEventListener("resize", update);
  return () => {
    win.removeEventListener("scroll", update);
    win.removeEventListener("resize", update);
    root.removeAttribute("data-qb-scrolled");
  };
}

/** Must start before page transitions: a link that acts on the page is not a navigation. */
export function startActions(doc: Document, { still }: { still: boolean }): () => void {
  const win = doc.defaultView;
  if (!win) return () => {};
  const offs = [
    registerAction(doc, "share", (c) => void share(c)),
    registerAction(doc, "copy", (c) => void copy(c, c.arg || win.location.href, c.arg ? "copied" : "linkCopied")),
    registerAction(doc, "scroll-top", () => win.scrollTo({ top: 0, behavior: still ? "instant" : "smooth" })),
    registerAction(doc, "back", back),
    startScrolled(doc, win),
  ];

  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-qb-action], [data-qb-maps]");
    if (!el) return;
    const name = el.dataset.qbAction;
    if (name !== undefined) {
      const handler = busOf(doc).get(name)?.at(-1);
      if (!handler || handler({ trigger: el, arg: el.dataset.qbActionArg ?? "", doc, win }) !== false) e.preventDefault();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const maps = mapsApp(el.dataset.qbMaps ?? "", win.navigator);
    if (!maps) return;
    e.preventDefault();
    openMaps(win, maps);
  };
  // Links only answer Enter; the ones announced as buttons answer Space too.
  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (e.key !== " " || !el?.matches?.('a[role="button"][data-qb-action]')) return;
    e.preventDefault();
    el.click();
  };
  doc.addEventListener("click", onClick);
  doc.addEventListener("keydown", onKey);
  return () => {
    doc.removeEventListener("click", onClick);
    doc.removeEventListener("keydown", onKey);
    offs.forEach((off) => off());
  };
}

/** The Studio canvas: nothing acts there, but triggers stay visible and the ones nobody answers are marked. */
export function markCanvasActions(doc: Document): () => void {
  const root = doc.documentElement;
  root.dataset.qbCanvas = "";
  const offs = (["share", "copy", "scroll-top", "back"] as const).map((name) => registerAction(doc, name, () => {}));
  return () => {
    offs.forEach((off) => off());
    delete root.dataset.qbCanvas;
  };
}
