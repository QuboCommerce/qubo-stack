import { baseCss, compileTheme, extraFontUrls, fontPreloads, googleFontsUrl, themeFontUses, introStaged, type CompileOptions, type Theme } from "@qubo/stylekit";
import { MODE_KEY } from "./runtime/mode";
import type { CSSProperties, ReactNode } from "react";
import { cameFromSite, currentLink, linkTarget, localHref, resolveLink, resolveMedia, SurfaceLayers, type RenderMetadata } from "./core";
import { pageBlocksNative, pageEffect, pageSettings, type PageSettings } from "./page-settings";
import { blockCss } from "./library/styles";
import { kitCss } from "./library/kits";
import { ConsentBanner } from "./library/consent";
import { videoSources } from "./library/video-player";
import { InstallSheet } from "./library/install";

const cssCache = new WeakMap<Theme, string>();

/** Compiled theme CSS (cached per theme object). */
export function themeCss(theme: Theme, opts?: CompileOptions): string {
  if (opts) return compileTheme(theme, opts).css;
  let css = cssCache.get(theme);
  if (!css) {
    css = compileTheme(theme).css;
    cssCache.set(theme, css);
  }
  return css;
}

/**
 * Theme CSS plus its Google Fonts stylesheets and preloads of uploaded font files. Apps that self-host the same
 * fonts (e.g. via next/font) pass `fonts={false}`.
 */
export function ThemeStyles({ theme, includeBase = true, fonts = true }: { theme: Theme; includeBase?: boolean; fonts?: boolean }) {
  const css = (includeBase ? baseCss + blockCss : "") + themeCss(theme) + kitCss(theme);
  const href = fonts ? googleFontsUrl(theme) : null;
  return (
    <>
      {fonts ? fontPreloads(theme).map((f) => <link key={f.href} rel="preload" as="font" type={f.type} href={f.href} crossOrigin="anonymous" />) : null}
      {href ? <link rel="stylesheet" href={href} data-qubo-fonts={theme.id} /> : null}
      {fonts ? extraFontUrls(theme, themeFontUses(theme)).map((url) => <link key={url} rel="stylesheet" href={url} />) : null}
      <style data-qubo-theme={theme.id} dangerouslySetInnerHTML={{ __html: css }} />
    </>
  );
}

/**
 * The page's site-wide effect (the page's own pick, else the theme's). A
 * scheduled one renders hidden; the site runtime switches it on in its window.
 */
function PageEffect({ theme, page }: { theme: Theme; page?: PageSettings }) {
  const fx = pageEffect(theme, page);
  if (!fx) return null;
  return (
    <div
      className="qb-effect"
      data-effect={fx.effect.id}
      data-effect-kind={fx.effect.kind}
      data-effect-scope="page"
      data-effect-schedule={fx.schedule}
      aria-hidden="true"
    />
  );
}

/**
 * Inline script placed before the intro: a visitor who already saw it this
 * session gets `data-qb-intro-seen` on <html> before first paint, which hides
 * it. After it plays, the attribute is set so client navigations never replay it.
 */
export function introScript(frequency: "session" | "visit" | "load", totalMs: number): string {
  const remember = frequency === "session";
  const skip =
    frequency === "load"
      ? `if(${cameFromSite}){h.setAttribute("data-qb-intro-seen","");return}`
      : "";
  return `(function(){var h=document.documentElement,k="qb-intro";try{${skip}if(${remember}&&sessionStorage.getItem(k)){h.setAttribute("data-qb-intro-seen","");return}${remember ? 'sessionStorage.setItem(k,"1")' : ""}}catch(e){}setTimeout(function(){h.setAttribute("data-qb-intro-seen","")},${totalMs + 100})})();`;
}

/**
 * Inline script right after a staged intro: opens it before first paint, or
 * marks it seen when this visit should not get one, so nothing is downloaded
 * for it. An early scroll is remembered for the runtime; if the runtime never
 * arrives, the intro leaves on its own.
 */
export function stagedIntroScript(frequency: "session" | "visit" | "load", interaction: boolean): string {
  const skip =
    frequency === "load"
      ? `if(${cameFromSite})return seen();`
      : frequency === "session"
        ? 'if(sessionStorage.getItem("qb-intro"))return seen();sessionStorage.setItem("qb-intro","1");'
        : "";
  const early = interaction
    ? 'function hit(e){if(e.type!=="wheel"||Math.abs(e.deltaY)>10)w.__quboIntro.hit=true}["wheel","touchmove"].forEach(function(t){w.addEventListener(t,hit,{passive:true,once:true})});'
    : "";
  return `(function(){var w=window,d=document,h=d.documentElement,s=d.currentScript.previousElementSibling;function seen(){h.removeAttribute("data-qb-intro-stage");h.setAttribute("data-qb-intro-seen","")}if(w.matchMedia("(prefers-reduced-motion: reduce)").matches)return seen();try{${skip}}catch(e){}w.__quboIntro={at:Date.now()};h.setAttribute("data-qb-intro-stage",s.getAttribute("data-stage"));${early}var v=s.querySelector("video");if(v){v.muted=true;if(v.dataset.poster)v.poster=v.dataset.poster;var l=JSON.parse(v.dataset.sources).filter(function(x){return(!x.media||w.matchMedia(x.media).matches)&&(!x.type||v.canPlayType(x.type))});if(l[0]){v.src=l[0].src;var q=v.play();if(q)q.catch(function(){})}}setTimeout(function(){if(!s.hasAttribute("data-live"))seen()},${STAGED_GIVE_UP})})();`;
}

/** How long a staged intro waits for the site runtime before it leaves on its own. */
const STAGED_GIVE_UP = 10000;
const quickLinks = { en: "Quick links", fr: "Liens rapides", nl: "Snelle links" };

/** The first-visit brand intro of a page (theme.motion.intro). Storefront only: the editor never passes `intro`. */
/** The theme's first-visit cover. `contained` plays it inside the nearest positioned box (Studio preview). */
export function Intro({ theme, contained = false, metadata = { theme } }: { theme: Theme; contained?: boolean; metadata?: RenderMetadata }) {
  const i = theme.motion.intro;
  if (!contained && (!i.enabled || theme.motion.profile === "none")) return null;
  if (!contained && i.pages === "home" && currentLink(localHref("/", metadata), metadata) !== "page") return null;
  const b = theme.brand;
  const src =
    i.icon === "mark" ? b.mark?.url || b.logo?.url : i.icon === "logoInverse" ? b.logoInverse?.url || b.logo?.url : b.logo?.url || b.mark?.url;
  const onDark = i.icon === "auto" ? b.logoInverse?.url : undefined;
  const style = {
    "--qb-intro-hold": `${i.hold}ms`,
    "--qb-intro-duration": `${i.duration}ms`,
    "--qb-intro-ease": i.easing || theme.motion.easing,
    "--qb-intro-scale": String(i.iconScale),
    "--qb-intro-grow": String(i.grow),
  } as CSSProperties;
  const paint = <div className="qb-intro-paint" data-gradient={i.gradient || undefined} />;
  const doors = (
    <>
      <div className="qb-intro-door" data-side="start">{paint}</div>
      <div className="qb-intro-door" data-side="end">{paint}</div>
      {i.seam ? <span className="qb-intro-seam" /> : null}
      <div className="qb-intro-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" data-on={onDark ? "light" : undefined} /> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {onDark ? <img src={onDark} alt="" data-on="dark" /> : null}
      </div>
    </>
  );
  if (introStaged(i)) {
    const { video, videoAlt, videoMobile, videoMobileAlt, poster } = i.media;
    const sources = videoSources({ wide: [video, videoAlt], phone: [videoMobile, videoMobileAlt] }, metadata).map((v) => (v.media ? { ...v, media: "(max-width: 639px)" } : v));
    const still = resolveMedia(poster, metadata)?.src;
    const media = sources.length > 0 || Boolean(still);
    const links = i.links.flatMap(({ label, link }) => {
      const href = resolveLink(link, metadata);
      return label && href ? [{ label, href, attrs: linkTarget(link) }] : [];
    });
    const half = Math.ceil(links.length / 2);
    const lang = (metadata.locale || metadata.site?.locale || "en").slice(0, 2).toLowerCase();
    return (
      <>
        <div
          className="qb-intro-screen"
          data-staged=""
          data-stage={media ? "media" : "cover"}
          data-media={media || undefined}
          data-brand-exit={i.stages.brandExit}
          data-contained={contained || undefined}
          data-scheme={i.scheme || theme.defaultScheme}
          data-exit={i.exit}
          style={
            {
              ...style,
              "--qb-intro-cover": `${i.stages.coverMs}ms`,
              "--qb-intro-from": String(i.stages.brandFrom),
              "--qb-intro-to": String(Number((i.stages.brandTo * i.grow).toFixed(3))),
              "--qb-intro-brand-exit": `${i.stages.brandExitMs}ms`,
            } as CSSProperties
          }
          aria-hidden={links.length && !contained ? undefined : "true"}
          suppressHydrationWarning
        >
          {media ? (
            <div className="qb-intro-media" aria-hidden="true">
              {/* The script below sets the file and poster, so a visit without the intro downloads neither. */}
              <video muted playsInline preload="auto" loop={!i.endOn.includes("media-end")} tabIndex={-1} data-sources={JSON.stringify(sources)} data-poster={still} suppressHydrationWarning />
            </div>
          ) : null}
          {doors}
          {links.length ? (
            <nav className="qb-intro-links" aria-label={quickLinks[lang as keyof typeof quickLinks] ?? quickLinks.en}>
              {[links.slice(0, half), links.slice(half)].map((row, n) =>
                row.length ? (
                  <div key={n}>
                    {row.map((l, k) => (
                      <a key={k} href={contained ? undefined : l.href} {...l.attrs}>
                        {l.label}
                      </a>
                    ))}
                  </div>
                ) : null,
              )}
            </nav>
          ) : null}
        </div>
        {contained ? null : <script dangerouslySetInnerHTML={{ __html: stagedIntroScript(i.frequency, i.endOn.includes("interaction")) }} />}
      </>
    );
  }
  return (
    <>
      {contained ? null : <script dangerouslySetInnerHTML={{ __html: introScript(i.frequency, i.hold + i.duration) }} />}
      <div className="qb-intro-screen" data-contained={contained || undefined} data-scheme={i.scheme || theme.defaultScheme} data-exit={i.exit} style={style} aria-hidden="true">
        {doors}
      </div>
    </>
  );
}

export type ThemeMode = "light" | "dark" | "system";

/**
 * Inline script, first child of the theme root: swaps `data-mode` for the
 * visitor's stored choice before first paint. Pages are full document loads,
 * so this runs on every page.
 */
export function modeScript(): string {
  return `(function(){try{var m=localStorage.getItem(${JSON.stringify(MODE_KEY)});if(m==="light"||m==="dark")document.currentScript.parentElement.setAttribute("data-mode",m)}catch(e){}})();`;
}

/** Scopes a subtree to a theme: `data-theme` + page scheme + mode. */
export function ThemeRoot({
  theme,
  scheme,
  mode,
  children,
  styles = true,
  className,
  page,
  intro = false,
  rememberMode = false,
  metadata,
}: {
  theme: Theme | undefined;
  scheme?: string;
  mode?: ThemeMode;
  children: ReactNode;
  styles?: boolean;
  className?: string;
  /** Per-page transition and effect overrides (document root props). */
  page?: PageSettings;
  /** Render the theme's first-visit intro (storefront pages only). */
  intro?: boolean;
  /** Apply the visitor's stored light/dark choice (storefront). */
  rememberMode?: boolean;
  /** Carries the site's cookie banner and install sheet, when it has them. */
  metadata?: RenderMetadata;
}) {
  const banner = metadata?.consent ? <ConsentBanner consent={metadata.consent} metadata={metadata} scheme={theme?.defaultScheme} /> : null;
  const install = metadata?.app ? <InstallSheet app={metadata.app} metadata={metadata} scheme={theme?.defaultScheme} /> : null;
  if (!theme)
    return (
      <>
        {banner}
        {install}
        {children}
      </>
    );
  const dual = theme.modeStrategy === "dual";
  const effectiveMode = dual ? (mode ?? theme.defaultMode ?? "system") : theme.modeStrategy;
  return (
    <div
      data-theme={theme.id}
      data-scheme={scheme || theme.frame.canvasScheme || theme.defaultScheme}
      data-frame={theme.frame.mode}
      data-toast={theme.frame.toast}
      data-mode={effectiveMode}
      data-button-style={theme.defaultButton}
      data-page-kind={page?.kind}
      data-surface-host={theme.frame.canvasSurface ? "" : undefined}
      className={className}
      style={{ minHeight: page?.kind ? "100svh" : "100%" }}
      suppressHydrationWarning={dual && rememberMode}
    >
      {dual && rememberMode ? <script dangerouslySetInnerHTML={{ __html: modeScript() }} /> : null}
      {styles ? <ThemeStyles theme={theme} /> : null}
      {intro ? <Intro theme={theme} metadata={metadata} /> : null}
      {/* Later @view-transition rules win: this page opts out of the theme's crossfade. */}
      {pageBlocksNative(theme, page) ? <style>{"@view-transition { navigation: none; }"}</style> : null}
      <SurfaceLayers theme={theme} surface={theme.frame.canvasSurface} />
      {banner}
      {install}
      {children}
      <PageEffect theme={theme} page={page} />
    </div>
  );
}

type RootProps = { children: ReactNode; puck?: { metadata?: RenderMetadata } } & PageSettings;

export const themedRoot = {
  render: ({ children, puck, ...props }: RootProps) => (
    <ThemeRoot theme={puck?.metadata?.theme} mode={puck?.metadata?.mode} page={pageSettings(props)} intro={puck?.metadata?.intro} rememberMode={puck?.metadata?.rememberMode} metadata={puck?.metadata}>
      {children}
    </ThemeRoot>
  ),
};

