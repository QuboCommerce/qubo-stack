import type { ConsentChoice } from "../core/context";
import { registerAction } from "./actions";
import { syncAnalytics } from "./analytics";

/**
 * What the visitor agreed to: opens the cookie banner, remembers the choice in
 * a first-party cookie, loads content that waited for it and starts analytics.
 * `window.qubo.consent` is the same thing for scripts of a site; it is absent
 * on sites without a banner, where nothing has to wait.
 */

export const CONSENT_COOKIE = "qb_consent";
const MAX_AGE = 180 * 24 * 60 * 60;
/** `STAFF_HINT_COOKIE` of @qubo/shared: site ids the signed-in team member works on. */
const STAFF_COOKIE = "qubo_staff";

const choices = ["functional", "analytics", "marketing"] as const satisfies readonly ConsentChoice[];
type Choices = Record<ConsentChoice, boolean>;

/** `decided` is false until the visitor answers the banner; everything but `necessary` is off then. */
export type ConsentState = Choices & { necessary: true; decided: boolean };
export type ConsentApi = {
  get(): ConsentState;
  /** Stores a choice; categories left out keep what they had. */
  set(patch: Partial<Choices>): void;
  /** Runs after every change until the returned function is called. */
  on(listener: (state: ConsentState) => void): () => void;
};

function cookieValue(cookies: string, name: string): string | null {
  const pair = cookies.split("; ").find((c) => c.startsWith(`${name}=`));
  if (!pair) return null;
  try {
    return decodeURIComponent(pair.slice(name.length + 1));
  } catch {
    return null;
  }
}

/** The stored choice, or an undecided state when there is none for this version of the banner. */
export function readConsent(cookies: string, version: string): ConsentState {
  let stored: { v?: unknown; c?: unknown } | null = null;
  try {
    stored = JSON.parse(cookieValue(cookies, CONSENT_COOKIE) ?? "null");
  } catch {}
  const decided = stored?.v === version && Array.isArray(stored.c);
  const agreed = decided ? (stored!.c as unknown[]) : [];
  return { necessary: true, decided, functional: agreed.includes("functional"), analytics: agreed.includes("analytics"), marketing: agreed.includes("marketing") };
}

export function consentCookie(version: string, state: Choices, { now, secure }: { now: number; secure: boolean }): string {
  const value = { v: version, c: choices.filter((c) => state[c]), t: now };
  return `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(value))}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** Signed-in team members of this site: their visits are not counted. */
export const isStaff = (cookies: string, siteId: string) => Boolean(siteId) && (cookieValue(cookies, STAFF_COOKIE) ?? "").split(".").includes(siteId);

/** Loads the content of a gate, or takes it out again. */
function setGate(gate: HTMLElement, open: boolean) {
  if (open === (gate.dataset.state === "ready")) return;
  gate.dataset.state = open ? "ready" : "waiting";
  gate.querySelectorAll<HTMLElement>("[data-qb-src]").forEach((el) => {
    if (open) return el.setAttribute("src", el.dataset.qbSrc!);
    // A frame keeps running when its src goes; a copy without one starts empty.
    const empty = el.cloneNode(true) as HTMLElement;
    empty.removeAttribute("src");
    el.replaceWith(empty);
  });
}

/** Runs once the first-visit intro has left the page; right away when there is none. */
export function afterIntro(doc: Document, run: () => void): () => void {
  const html = doc.documentElement;
  if (!doc.querySelector(".qb-intro-screen") || html.hasAttribute("data-qb-intro-seen")) {
    run();
    return () => {};
  }
  const seen = new MutationObserver(() => {
    if (!html.hasAttribute("data-qb-intro-seen")) return;
    seen.disconnect();
    run();
  });
  seen.observe(html, { attributes: true, attributeFilter: ["data-qb-intro-seen"] });
  return () => seen.disconnect();
}

export function startConsent(doc: Document): () => void {
  const win = doc.defaultView;
  const root = doc.querySelector<HTMLElement>("[data-qb-consent-root]");
  const [banner, dialog] = Array.from(root?.querySelectorAll<HTMLDialogElement>("dialog") ?? []);
  if (!win || !root || !banner || !dialog) return () => {};
  const { version = "", categories = "", site = "", ga4 } = root.dataset;
  const used = categories.split(" ");
  const listeners = new Set<(state: ConsentState) => void>();
  let state = readConsent(doc.cookie, version);

  const gates = () => Array.from(doc.querySelectorAll<HTMLElement>("[data-qb-consent]"));
  /** What the dialog lists: categories the site uses, and any this page or an earlier answer adds. */
  const listed = () => choices.filter((c) => used.includes(c) || state[c] || gates().some((g) => g.dataset.qbConsent === c));
  const input = (c: ConsentChoice) => dialog.querySelector<HTMLInputElement>(`input[name="${c}"]`)!;

  const apply = () => {
    for (const gate of gates()) setGate(gate, state[gate.dataset.qbConsent as ConsentChoice]);
    if (ga4 && !isStaff(doc.cookie, site)) syncAnalytics(win, ga4, state);
  };

  const showBanner = () => {
    if (state.decided || banner.open || dialog.open) return;
    // `show()` would pull the focus into a banner that does not block the page.
    if (banner.dataset.style === "modal") banner.showModal();
    else banner.setAttribute("open", "");
  };
  const hideBanner = () => {
    if (!banner.open) return;
    if (banner.dataset.style === "modal") banner.close();
    else banner.removeAttribute("open");
  };

  const set = (patch: Partial<Choices>) => {
    for (const c of choices) if (typeof patch[c] === "boolean") state = { ...state, [c]: patch[c] };
    state = { ...state, decided: true };
    doc.cookie = consentCookie(version, state, { now: Date.now(), secure: win.location.protocol === "https:" });
    hideBanner();
    if (dialog.open) dialog.close();
    apply();
    listeners.forEach((l) => l(state));
  };

  const openChoices = () => {
    if (dialog.open) return;
    hideBanner();
    const rows = listed();
    for (const c of choices) {
      input(c).checked = state[c];
      input(c).closest("li")!.hidden = !rows.includes(c);
    }
    dialog.showModal();
  };

  const onClick = (e: MouseEvent) => {
    const el = e.target as Element | null;
    const allow = el?.closest?.<HTMLElement>("[data-qb-consent-allow]");
    if (allow) {
      const gate = allow.closest<HTMLElement>("[data-qb-consent]");
      set({ [allow.dataset.qbConsentAllow as ConsentChoice]: true });
      // The button is gone; keyboard and screen reader users continue in what it loaded.
      gate?.querySelector<HTMLElement>("[data-qb-src]")?.focus({ preventScroll: true });
      return;
    }
    // A click on the backdrop lands on the dialog itself; inside, on its content or its padding.
    if (el === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
      return;
    }
    const act = root.contains(el) ? el?.closest<HTMLElement>("[data-qb-consent-do]")?.dataset.qbConsentDo : undefined;
    const all = (on: boolean) => set(Object.fromEntries(on ? listed().map((c) => [c, true]) : choices.map((c) => [c, false])));
    if (act === "accept") all(true);
    else if (act === "reject") all(false);
    else if (act === "customise") openChoices();
    else if (act === "close") dialog.close();
    else if (act === "save") set(Object.fromEntries(listed().map((c) => [c, input(c).checked])));
  };
  // Closed without an answer: the question is still open.
  const onClose = () => {
    if (state.decided) return;
    showBanner();
    banner.querySelector<HTMLElement>('[data-qb-consent-do="customise"]')?.focus({ preventScroll: true });
  };
  // A page back from the browser's cache may have missed an answer given on another one.
  const onShow = (e: PageTransitionEvent) => {
    if (!e.persisted) return;
    state = readConsent(doc.cookie, version);
    if (state.decided) hideBanner();
    apply();
    listeners.forEach((l) => l(state));
  };

  const host = win as Window & { qubo?: { consent?: ConsentApi } };
  const api: ConsentApi = {
    get: () => state,
    set,
    on: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  host.qubo = { ...host.qubo, consent: api };

  doc.addEventListener("click", onClick);
  dialog.addEventListener("close", onClose);
  win.addEventListener("pageshow", onShow);
  const offAction = registerAction(doc, "open-consent", openChoices);
  apply();
  const offIntro = afterIntro(doc, showBanner);

  return () => {
    offIntro();
    offAction();
    doc.removeEventListener("click", onClick);
    dialog.removeEventListener("close", onClose);
    win.removeEventListener("pageshow", onShow);
    hideBanner();
    if (dialog.open) dialog.close();
    if (host.qubo?.consent === api) delete host.qubo.consent;
  };
}
