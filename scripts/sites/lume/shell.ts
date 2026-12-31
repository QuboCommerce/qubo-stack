import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../lib/build";
import { pageLink, type Shell } from "./content";
import { toDocument } from "./document";
import type { MediaKit } from "./media";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const paragraph = (s: string) => `<p>${escape(s)}</p>`;

/** What the header block has no field for: logo and button size, link weight, a centred bar and an outlined menu button. */
const headerCss = `
border-radius: 0 0 16px 16px;
.qb-site-header { min-height: 44px; padding-inline: 24px; }
.qb-site-brand img { height: 30.6px; }
.qb-site-nav-list { justify-content: center; }
.qb-site-nav-list a { font-weight: 400; }
.qb-site-actions { gap: 8px; }
.qb-site-actions > .qb-site-cta { min-height: 44px; padding: 8px 24px; gap: 8px; font-size: 16px; }
.qb-site-actions > .qb-site-cta svg { width: 20px; height: 20px; }
.qb-site-actions > .qb-site-menu-toggle { align-items: center; justify-content: center; width: 50px; height: 44px; border: 1px solid currentColor; border-radius: 16px; }
.qb-site-menu-toggle svg { width: 16px; height: 16px; }
@media (max-width: 767px) { .qb-site-brand { margin-inline-start: 3px; } .qb-site-actions > .qb-site-cta { padding-inline: 20px; } .qb-site-actions > .qb-site-cta svg { width: 24px; height: 24px; } }
@media (min-width: 768px) {
  .qb-site-header { min-height: 50px; }
  .qb-site-brand { margin: -8px 0 0 8px; }
  .qb-site-brand img { height: 22px; }
}
@media (min-width: 1024px) { .qb-site-header { padding-inline: 16px; } }
@media (min-width: 1280px) { .qb-site-header { padding-inline: 32px; } }
@media (min-width: 1440px) { .qb-site-nav { margin-inline-start: 120px; } .qb-site-nav-list { gap: 104px; --qb-site-gap: 104px; } }
@media (min-width: 1600px) { .qb-site-nav-list { gap: 152px; --qb-site-gap: 152px; } }
`;

/** The closing lines are 12px, below the smallest Text size, and the social links have no spacing field. */
const footerCss = `
.qb-social { column-gap: 24px; text-shadow: 2px 2px 2px rgb(0 0 0 / 0.15); }
p a { text-underline-offset: auto; }
p { line-height: 20px; }
p:not(:has(a)) { font-size: 12px; line-height: 16px; }
@media (min-width: 768px) { p:not(:has(a)) { letter-spacing: 0.3px; } }
`;

export function headerDocument(kit: MediaKit, shell: Shell): DocumentData {
  const nav = shell.nav.map((n) => ({ label: n.label, link: pageLink(n.page), showOn: n.bar ? "all" : "menu", breakBefore: n.breakBefore ?? false, image: { alt: "" }, children: [] }));
  return toDocument("lume-header", [
    section(
      "SiteHeader",
      {
        name: shell.siteName,
        logo: { ...kit.get("/branding/lume-darkbrown.svg"), alt: shell.siteName },
        logoDark: { ...kit.get("/branding/lume-cream.svg"), alt: shell.siteName },
        links: nav,
        menu: "sheet",
        side: "right",
        // Below 1024 the links and the button do not fit next to each other.
        collapseAt: "lg",
        position: "overlay",
        hideOnScroll: true,
        entrance: "drop",
        tone: "light",
        indicator: "underline-slide",
        separators: true,
        linkShadow: "nav",
        linkSpacing: { base: "md", lg: "xl", xl: "2xl", "2xl": "3xl" },
        showSearch: false,
        showAccount: false,
        showCart: false,
        languageSwitch: false,
        ctaLabel: shell.cta.label,
        ctaLink: pageLink(shell.cta.page),
        ctaIcon: "calendar-check",
        ctaStyle: "header",
        ctaMobile: "icon",
        ctaHideOnTarget: true,
        sheet: { width: { base: { v: 75, u: "vw" }, sm: { v: 384, u: "px" } }, radius: "custom", radiusPx: 32, scheme: "cream", surface: "sheet", blur: 12, showLogo: true, itemEntrance: "stagger", activeStyle: "pill" },
        section: { scheme: "header", width: "full", spacingTop: { base: "md", lg: "sm", xl: "lg" }, spacingBottom: { base: "md", lg: "sm", xl: "lg" }, anchorId: "header" },
        css: headerCss,
      },
      { "sheet.footer": [block("Button", { label: shell.menuButton, link: { kind: "action", value: "install-app" }, buttonStyle: "shine", size: "sm", fullWidth: true })] },
    ),
  ]);
}

export function footerDocument(shell: Shell): DocumentData {
  const [instagram, tiktok] = shell.business.social;
  return toDocument("lume-footer", [
    section(
      "Section",
      { align: "top", gap: "sm", section: { scheme: "canvas", shape: "bare", width: "full", spacingTop: { base: "2xl", md: "xl" }, spacingBottom: { base: "2xl", md: "xl" }, anchorId: "footer", entrance: "none" }, css: footerCss },
      [
        // Links are 44px high to tap; the margins put the text where 24px links would have it.
        block("SocialLinks", {
          tune: { base: { mt: 6, mb: -10 } },
          look: "icon-label",
          items: [
            { platform: "instagram", url: instagram, label: shell.footer.instagram },
            { platform: "tiktok", url: tiktok, label: shell.footer.tiktok },
          ],
        }),
        block("Text", { body: `<p><a href="/${shell.footer.termsPage}">${escape(shell.footer.terms)}</a></p>`, size: "-1", align: "center", tune: { base: { mb: 8 } } }),
        ...shell.footer.lines.map((line, i, all) => block("Text", { body: paragraph(line), size: "-1", align: "center", ...(i === all.length - 1 ? { tune: { base: { mt: 8, mb: 16 } } } : {}) })),
      ],
    ),
  ]);
}

export function overlayDocument(shell: Shell, welcome: string): DocumentData {
  return toDocument("lume-overlay", [
    // Only a section may sit at the top; this one has no height of its own.
    section("Section", { gap: "none", section: { scheme: "cream", shape: "bare", width: "full", spacingTop: "none", spacingBottom: "none", entrance: "none" } }, [
      block("ScrollTop", { buttonStyle: "round", position: "bottom-end" }),
      block(
        "Nudge",
        {
          form: "toast",
          position: "top",
          scheme: "cream",
          when: { triggers: { load: false, delay: true, idle: false, scroll: false, exitIntent: false, afterNavigation: false }, delay: 200, pages: "include", pageList: shell.nudge.pages.map((p) => ({ page: pageLink(p) })) },
          frequency: { cooldownDays: 7, maxShows: 0 },
          hideAfter: 10000,
          dismiss: "both",
        },
        [block("Text", { body: paragraph(shell.nudge.text), size: "-1", weight: "500" })],
      ),
      block("ChatLauncher", {
        title: shell.chat.title,
        greeting: welcome,
        launcher: shell.chat.launcher,
        assistant: true,
        askContact: "off",
        allowFiles: false,
        labels: { ...shell.chat.labels, placeholder: shell.chat.placeholder, send: shell.chat.send, close: shell.chat.close },
      }),
    ]),
  ]);
}
