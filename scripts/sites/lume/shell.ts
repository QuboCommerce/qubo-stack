import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../lib/build";
import { pageLink, type Shell } from "./content";
import { toDocument } from "./document";
import type { MediaKit } from "./media";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const paragraph = (s: string) => `<p>${escape(s)}</p>`;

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
        linkSpacing: { base: "md", lg: "xl", xl: "custom" },
        linkSpacingPx: { base: 32, xl: 105, "2xl": 153 },
        linkWeight: "400",
        // Centred in the room between the logo and the button, then moved to where the live bar has them.
        linksAlign: "center",
        linksShift: { base: 0, xl: 60 },
        logoHeight: { base: 30.5, md: 22 },
        logoShift: { base: { x: 3, y: -1.5 }, md: { x: 0, y: -4 }, lg: { x: 8, y: -4 } },
        barHeight: { base: 44, md: 50 },
        sideSpacing: { base: "md", lg: "sm", xl: "lg" },
        corners: "md",
        actionsSpacing: "2xs",
        menuButton: "outline",
        showSearch: false,
        showAccount: false,
        showCart: false,
        languageSwitch: false,
        ctaLabel: shell.cta.label,
        ctaLink: pageLink(shell.cta.page),
        ctaIcon: "calendar-check",
        ctaStyle: "header",
        ctaSize: "md",
        ctaIconSize: { base: "lg", md: "md" },
        ctaMobile: "icon",
        ctaHideOnTarget: true,
        ctaInMenu: false,
        sheet: { width: { base: { v: 75, u: "vw" }, sm: { v: 384, u: "px" } }, radius: "custom", radiusPx: 32, scheme: "cream", surface: "sheet", blur: 12, showLogo: true, itemEntrance: "stagger", activeStyle: "pill" },
        section: { scheme: "header", width: "full", spacingTop: { base: "md", lg: "sm", xl: "lg" }, spacingBottom: { base: "md", lg: "sm", xl: "lg" }, anchorId: "header" },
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
      { align: "top", gap: "sm", section: { scheme: "canvas", shape: "bare", width: "full", spacingTop: { base: "2xl", md: "xl" }, spacingBottom: { base: "2xl", md: "xl" }, anchorId: "footer", entrance: "none" } },
      [
        // Links are 44px high to tap; the margins put the text where 24px links would have it.
        block("SocialLinks", {
          tune: { base: { mt: 6.5, mb: -10 }, md: { mt: 6, mb: -10 } },
          look: "icon-label",
          gap: "md",
          labelShadow: "softer",
          items: [
            { platform: "instagram", url: instagram, label: shell.footer.instagram },
            { platform: "tiktok", icon: "glyph:tiktok", url: tiktok, label: shell.footer.tiktok },
          ],
        }),
        block("Text", { body: `<p><a href="/${shell.footer.termsPage}">${escape(shell.footer.terms)}</a></p>`, size: "-1", leading: "normal", align: "center", tune: { base: { mb: 7 } } }),
        ...shell.footer.lines.map((line, i, all) => block("Text", { body: paragraph(line), size: "-2", leading: "snug", tracking: { base: "normal", md: "wide" }, align: "center", ...(i === all.length - 1 ? { tune: { base: { mt: 7, mb: 16 } } } : {}) })),
      ],
    ),
  ]);
}

export function overlayDocument(shell: Shell, chat: { welcome: string; suggestions: string[] }): DocumentData {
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
        status: shell.chat.status,
        greeting: chat.welcome,
        suggestions: chat.suggestions.map((text) => ({ text })),
        launcher: shell.chat.launcher,
        assistant: true,
        askContact: "off",
        allowFiles: false,
        labels: { ...shell.chat.labels, placeholder: shell.chat.placeholder, send: shell.chat.send, close: shell.chat.close },
      }),
    ]),
  ]);
}
