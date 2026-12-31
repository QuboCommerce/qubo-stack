import type { ConsentChoice } from "../core/context";

type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; __quboGa4?: string } & Record<`ga-disable-${string}`, boolean | undefined>;

const signals = (c: Record<ConsentChoice, boolean>) => {
  const say = (v: boolean) => (v ? "granted" : "denied");
  return { analytics_storage: say(c.analytics), ad_storage: say(c.marketing), ad_user_data: say(c.marketing), ad_personalization: say(c.marketing) };
};

/** Removes Google Analytics' own cookies, which sit on the widest domain the browser accepts. */
function dropCookies({ document: doc, location }: Window) {
  const labels = location.hostname.split(".");
  for (const pair of doc.cookie.split("; ")) {
    const name = pair.split("=")[0]!;
    if (!/^_ga(_|$)/.test(name)) continue;
    doc.cookie = `${name}=; Path=/; Max-Age=0`;
    for (let i = 0; i < labels.length - 1; i++) doc.cookie = `${name}=; Path=/; Max-Age=0; Domain=${labels.slice(i).join(".")}`;
  }
}

/**
 * Google Analytics 4 with Consent Mode v2. Nothing is requested before the
 * visitor agrees to `analytics`; taking that back stops it on the same page.
 * Every page of a site is a full load, so `config` counts each one.
 */
export function syncAnalytics(win: Window, id: string, choices: Record<ConsentChoice, boolean>): void {
  const w = win as GtagWindow;
  w[`ga-disable-${id}`] = !choices.analytics;
  if (w.__quboGa4) w.gtag?.("consent", "update", signals(choices));
  if (!choices.analytics) return dropCookies(win);
  if (w.__quboGa4) return;
  w.__quboGa4 = id;
  const layer = (w.dataLayer ??= []);
  // gtag.js only reads `arguments` objects, not arrays.
  w.gtag ??= function () {
    layer.push(arguments);
  };
  w.gtag("consent", "default", signals({ functional: false, analytics: false, marketing: false }));
  w.gtag("consent", "update", signals(choices));
  w.gtag("js", new Date());
  w.gtag("config", id, { anonymize_ip: true });
  const script = win.document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  win.document.head.append(script);
}
