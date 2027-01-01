import { registerAction } from "./actions";
import { afterIntro } from "./consent";
import { showToast } from "./toast";

/**
 * Installing the site as an app. Chromium hands the page an install prompt;
 * everywhere else the visitor has to find the browser's own command, so the
 * install sheet shows where it is in this browser.
 */

/** How this browser installs a website. `open-*`: it cannot, and which browser can. */
export type InstallWay = "iphone" | "ipad" | "ios-browser" | "mac" | "menu" | "open-safari" | "open-chrome" | "unsupported";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };
type AppWindow = Window & { quboInstallPrompt?: InstallPrompt };
type AppNavigator = Navigator & { standalone?: boolean; getInstalledRelatedApps?: () => Promise<unknown[]> };

/** The page runs in the installed app instead of a browser tab. `standalone` is what iOS answers. */
export function isStandalone(win: Window): boolean {
  return win.matchMedia("(display-mode: standalone), (display-mode: minimal-ui)").matches || (win.navigator as AppNavigator).standalone === true;
}

/**
 * Inline script for the top of `<body>` of an installable site. It says on <html>
 * whether this is the app or a browser, and keeps the install prompt, which can
 * come before the runtime is loaded.
 */
export function appScript(): string {
  return `(function(){document.documentElement.setAttribute("data-qb-display",navigator.standalone===true||matchMedia("(display-mode: standalone), (display-mode: minimal-ui)").matches?"standalone":"browser");addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.quboInstallPrompt=e})})();`;
}

/** Apps that open links in a window of their own. */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance|TikTok|LinkedInApp|Snapchat|Pinterest|\bLine\//i;

export function installWay({ userAgent: ua, maxTouchPoints }: Pick<Navigator, "userAgent" | "maxTouchPoints">): InstallWay {
  // An iPad asks for desktop pages by default and then calls itself a Mac.
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  if (ipad || /iPhone|iPod/.test(ua)) {
    if (IN_APP.test(ua) || !/Safari\//.test(ua)) return "open-safari";
    if (/CriOS|FxiOS|EdgiOS|OPT\/|DuckDuckGo/.test(ua)) {
      // Other browsers can add to the home screen since iOS 16.4.
      const [, major, minor] = /OS (\d+)[_.](\d+)/.exec(ua) ?? [];
      return major && Number(major) + Number(minor) / 100 < 16.04 ? "open-safari" : "ios-browser";
    }
    return ipad ? "ipad" : "iphone";
  }
  if (IN_APP.test(ua) || /; wv\)/.test(ua)) return "open-chrome";
  if (/Android/.test(ua)) return "menu";
  if (/Firefox\//.test(ua)) return "unsupported";
  if (/Macintosh/.test(ua) && !/Chrome\//.test(ua)) return Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0) >= 17 ? "mac" : "unsupported";
  return "menu";
}

/** Answers `install-app` while the site can still be installed. `?install` in the address opens the sheet. */
export function startApp(doc: Document): () => void {
  const win = doc.defaultView as AppWindow | null;
  const sheet = doc.querySelector<HTMLDialogElement>("dialog[data-qb-install]");
  if (!win || !sheet || isStandalone(win)) return () => {};
  const nav = win.navigator as AppNavigator;
  const way = installWay(nav);
  const offs: (() => void)[] = [];

  const refresh = () => (sheet.dataset.way = win.quboInstallPrompt ? "prompt" : way);
  const open = () => {
    if (sheet.open) return;
    refresh();
    const link = new URL(win.location.href);
    link.searchParams.set("install", "");
    sheet.querySelectorAll<HTMLElement>('[data-qb-action="copy"]').forEach((el) => (el.dataset.qbActionArg = link.href.replace(/install=(?=&|#|$)/, "install")));
    sheet.showModal();
  };
  const ask = () => {
    const prompt = win.quboInstallPrompt;
    if (!prompt) return open();
    // A prompt works once. The browser sends a new one when it is willing to ask again.
    delete win.quboInstallPrompt;
    if (sheet.open) sheet.close();
    prompt.prompt().catch(open);
  };

  const offAction = registerAction(doc, "install-app", ask);
  const onPrompt = (e: Event) => {
    e.preventDefault();
    win.quboInstallPrompt = e as InstallPrompt;
    if (sheet.open) refresh();
  };
  const onInstalled = () => {
    offAction();
    if (sheet.open) sheet.close();
    showToast(doc, sheet.dataset.installed ?? "");
  };
  const onClick = (e: MouseEvent) => {
    const el = e.target as Element;
    if (el === sheet || el.closest("[data-qb-install-close]")) sheet.close();
  };
  win.addEventListener("beforeinstallprompt", onPrompt);
  win.addEventListener("appinstalled", onInstalled);
  sheet.addEventListener("click", onClick);
  offs.push(offAction, () => {
    win.removeEventListener("beforeinstallprompt", onPrompt);
    win.removeEventListener("appinstalled", onInstalled);
    sheet.removeEventListener("click", onClick);
    if (sheet.open) sheet.close();
  });

  let off = false;
  void (async () => {
    const installed = await nav.getInstalledRelatedApps?.().catch(() => []);
    if (off) return;
    if (installed?.length) return offAction();
    const url = new URL(win.location.href);
    if (!url.searchParams.has("install")) return;
    // Taken out of the address, so a reload or a shared link does not ask again.
    url.searchParams.delete("install");
    win.history.replaceState(win.history.state, "", url);
    offs.push(afterIntro(doc, open));
  })();
  return () => {
    off = true;
    offs.forEach((f) => f());
  };
}
