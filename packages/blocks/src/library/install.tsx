import type { ReactNode } from "react";
import type { AppInfo, RenderMetadata } from "../core";
import type { InstallWay } from "../runtime/app";

const closeLabels = { en: "Close", fr: "Fermer", nl: "Sluiten" };

/** The browser parts a step points at, drawn in the theme's colours: no other company's artwork. */
const Share = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 14V3m0 0L8.5 6.5M12 3l3.5 3.5M8 9.5H6.5v11h11v-11H16" />
  </svg>
);
const art = {
  toolbar: (
    <span className="qb-install-art" data-art="toolbar" aria-hidden="true">
      <i />
      <b>
        <Share />
      </b>
      <i />
    </span>
  ),
  list: (
    <span className="qb-install-art" data-art="list" aria-hidden="true">
      <i />
      <b>
        <i />
        <svg viewBox="0 0 24 24">
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M12 8.5v7M8.5 12h7" />
        </svg>
      </b>
      <i />
    </span>
  ),
  dialog: (icon?: string) => (
    <span className="qb-install-art" data-art="dialog" aria-hidden="true">
      <b />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {icon ? <img src={icon} alt="" loading="lazy" /> : <i />}
      <i />
    </span>
  ),
};

/**
 * What a visitor sees after "Install": the browser's own prompt behind one
 * button, or where this browser keeps the command. Every way is in the page and
 * CSS shows the one in `data-way`, so the page is the same for everyone and
 * stays cacheable. `preview` opens it for the settings.
 */
export function InstallSheet({ app, metadata, scheme, preview }: { app: AppInfo; metadata: RenderMetadata; scheme?: string; preview?: InstallWay | "prompt" }) {
  const say = (text: string, browser = "") => text.replaceAll("{name}", app.name).replaceAll("{browser}", browser);
  const t = app.texts;
  const close = closeLabels[(metadata.locale ?? "en").slice(0, 2).toLowerCase() as keyof typeof closeLabels] ?? closeLabels.en;
  const homeSteps = (share: string): ReactNode => (
    <ol className="qb-install-steps">
      <li>
        {art.toolbar}
        <span>{say(share)}</span>
      </li>
      <li>
        {art.list}
        <span>{say(t.addHome)}</span>
      </li>
      <li>
        {art.dialog(app.icon)}
        <span>{say(t.confirm)}</span>
      </li>
    </ol>
  );
  const elsewhere = (text: string, browser: string): ReactNode => (
    <>
      <p>{say(text, browser)}</p>
      <button type="button" className="qb-button" data-emphasis="primary" data-qb-action="copy">
        {t.copyLink}
      </button>
    </>
  );
  const ways: Record<InstallWay | "prompt", ReactNode> = {
    prompt: (
      <button type="button" className="qb-button" data-emphasis="primary" data-qb-action="install-app">
        {t.install}
      </button>
    ),
    iphone: homeSteps(t.shareIphone),
    ipad: homeSteps(t.shareIpad),
    "ios-browser": homeSteps(t.shareBrowser),
    mac: <p>{say(t.mac)}</p>,
    menu: <p>{say(t.menu)}</p>,
    "open-safari": elsewhere(t.openFirst, "Safari"),
    "open-chrome": elsewhere(t.openFirst, "Chrome"),
    unsupported: elsewhere(t.unsupported, "Chrome"),
  };
  return (
    <dialog className="qb-install" data-qb-install="" data-way={preview} data-installed={say(t.installed)} data-scheme={scheme} aria-labelledby="qb-install-title" open={preview ? true : undefined} suppressHydrationWarning>
      <div className="qb-install-body">
        <div className="qb-install-head">
          <div className="qb-install-icon">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {app.icon ? <img src={app.icon} alt="" width={64} height={64} loading="lazy" /> : <span aria-hidden="true">{app.shortName.slice(0, 1)}</span>}
            <small>{app.shortName}</small>
          </div>
          <div>
            <h2 id="qb-install-title" className="qb-install-title qb-heading qb-font-heading">
              {say(t.title)}
            </h2>
            <p>{say(t.body)}</p>
          </div>
          <button type="button" className="qb-consent-close" aria-label={close} data-qb-install-close="">
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {Object.entries(ways).map(([way, content]) => (
          <div key={way} className="qb-install-way" data-for={way}>
            {content}
          </div>
        ))}
      </div>
    </dialog>
  );
}
