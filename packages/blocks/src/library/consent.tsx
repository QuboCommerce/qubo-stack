import type { CSSProperties, ReactNode } from "react";
import { linkTarget, resolveLink, type BlockContext, type ConsentChoice, type ConsentInfo, type NodeRoot, type RenderMetadata } from "../core";
import { cx } from "./shared";

/** Wording around the banner that is not a setting. */
const words = {
  en: { policy: "Privacy policy", close: "Close" },
  fr: { policy: "Politique de confidentialité", close: "Fermer" },
  nl: { policy: "Privacybeleid", close: "Sluiten" },
};
const wordsOf = (meta: RenderMetadata) => words[(meta.locale ?? "en").slice(0, 2).toLowerCase() as keyof typeof words] ?? words.en;

type GateOptions = {
  category: ConsentChoice;
  /** The block's node handle, when the gated element is the block's root. */
  root?: NodeRoot;
  /** Where a visitor who does not agree can still find the content. */
  link?: { href: string; label: string };
  className?: string;
  size?: string;
  style?: CSSProperties;
};

/**
 * Third-party content that waits until the visitor agrees to its category.
 * `render` draws the content once: `load(url)` is its `src`, held back while it
 * waits, and `root` goes on its outermost element. Without a cookie banner, and
 * in the editor, the content comes out as is, with nothing around it.
 */
export function consentGate(
  ctx: BlockContext,
  { category, root = {}, link, className, size, style }: GateOptions,
  render: (at: { root: NodeRoot; load: (url: string) => { src: string } | { "data-qb-src": string } }) => ReactNode,
): ReactNode {
  const consent = ctx.metadata.consent;
  if (!consent || ctx.isEditing) return render({ root, load: (url) => ({ src: url }) });
  const { texts } = consent;
  return (
    <div {...root} className={cx("qb-consent-gate", className)} data-size={size} data-qb-consent={category} data-state="waiting" style={style}>
      {render({ root: {}, load: (url) => ({ "data-qb-src": url }) })}
      <div className="qb-consent-placeholder">
        <p>{texts.placeholderTitle}</p>
        <p>{texts.placeholderBody}</p>
        <button type="button" className="qb-button" data-emphasis="primary" data-size="sm" data-qb-consent-allow={category}>
          {texts.placeholderButton}
        </button>
        {link ? (
          <a href={link.href} target="_blank" rel="noopener noreferrer">
            {link.label}
          </a>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The cookie banner and the dialog behind "Choose". Both arrive closed, so the
 * page is the same for everyone and stays cacheable; the site runtime opens the
 * banner for visitors without a choice. `open` shows one of them right away,
 * for the preview in the settings.
 */
export function ConsentBanner({ consent, metadata, scheme, open }: { consent: ConsentInfo; metadata: RenderMetadata; scheme?: string; open?: "banner" | "choices" }) {
  const { texts } = consent;
  const w = wordsOf(metadata);
  const policy = resolveLink(consent.policyLink, metadata);
  const policyLink = policy ? (
    <p>
      <a href={policy} {...linkTarget(consent.policyLink)}>
        {w.policy}
      </a>
    </p>
  ) : null;
  // Refusing is as easy to see and to reach as accepting.
  const all = (
    <>
      <button type="button" className="qb-button" data-emphasis="primary" data-size="sm" data-qb-consent-do="reject">
        {texts.rejectAll}
      </button>
      <button type="button" className="qb-button" data-emphasis="primary" data-size="sm" data-qb-consent-do="accept">
        {texts.acceptAll}
      </button>
    </>
  );
  return (
    <div
      data-qb-consent-root=""
      data-version={consent.version}
      data-categories={consent.categories.join(" ")}
      data-site={metadata.site?.id}
      data-ga4={consent.ga4 || undefined}
      suppressHydrationWarning
    >
      <dialog className="qb-consent" data-style={consent.style} data-position={consent.position} data-scheme={scheme} aria-labelledby="qb-consent-title" open={open === "banner" || undefined} suppressHydrationWarning>
        <div className="qb-consent-copy">
          <h2 id="qb-consent-title" className="qb-consent-title qb-heading qb-font-heading">
            {texts.title}
          </h2>
          <p>{texts.body}</p>
          {policyLink}
        </div>
        <div className="qb-consent-actions">
          {all}
          <button type="button" className="qb-button" data-emphasis="outline" data-size="sm" data-qb-consent-do="customise">
            {texts.customise}
          </button>
        </div>
      </dialog>
      <dialog className="qb-consent" data-style="modal" data-qb-consent-choices="" data-scheme={scheme} aria-labelledby="qb-consent-choices-title" open={open === "choices" || undefined} suppressHydrationWarning>
        <div className="qb-consent-head">
          <h2 id="qb-consent-choices-title" className="qb-consent-title qb-heading qb-font-heading">
            {texts.title}
          </h2>
          <button type="button" className="qb-consent-close" aria-label={w.close} data-qb-consent-do="close">
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {policyLink ? <div className="qb-consent-copy">{policyLink}</div> : null}
        <ul className="qb-consent-list">
          {(["necessary", "functional", "analytics", "marketing"] as const).map((c) => (
            // A category the site does not use shows up only when this page has content waiting for it.
            <li key={c} hidden={c !== "necessary" && !consent.categories.includes(c)} suppressHydrationWarning>
              <label>
                <strong>{texts.categoryLabels[c]}</strong>
                <small>{texts.categoryHelp[c]}</small>
                <input type="checkbox" role="switch" name={c} defaultChecked={c === "necessary"} disabled={c === "necessary"} />
              </label>
            </li>
          ))}
        </ul>
        <div className="qb-consent-actions">
          {all}
          <button type="button" className="qb-button" data-emphasis="outline" data-size="sm" data-qb-consent-do="save">
            {texts.save}
          </button>
        </div>
      </dialog>
    </div>
  );
}
