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
        collapseAt: "md",
        position: "overlay",
        hideOnScroll: true,
        entrance: "drop",
        tone: "light",
        indicator: "underline-slide",
        separators: true,
        linkShadow: "nav",
        linkSpacing: { base: "xs", lg: "lg", xl: "2xl", "2xl": "3xl" },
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
        section: { scheme: "header", width: "full", spacingTop: "md", spacingBottom: "md", anchorId: "header" },
      },
      { "sheet.footer": [block("Button", { label: shell.menuButton, link: { kind: "action", value: "install-app" }, buttonStyle: "shine", fullWidth: true })] },
    ),
  ]);
}

export function footerDocument(shell: Shell): DocumentData {
  const [instagram, tiktok] = shell.business.social;
  return toDocument("lume-footer", [
    section(
      "Section",
      { align: "top", gap: "md", section: { scheme: "canvas", shape: "bare", width: "full", spacingTop: { base: "3xl" }, spacingBottom: { base: "3xl" }, anchorId: "footer", entrance: "none" } },
      [
        block("SocialLinks", {
          look: "icon-label",
          items: [
            { platform: "instagram", url: instagram, label: shell.footer.instagram },
            { platform: "tiktok", url: tiktok, label: shell.footer.tiktok },
          ],
        }),
        block("Text", { body: `<p><a href="/${shell.footer.termsPage}">${escape(shell.footer.terms)}</a></p>`, size: "-1", align: "center" }),
        ...shell.footer.lines.map((line) => block("Text", { body: paragraph(line), size: "-1", align: "center" })),
      ],
    ),
  ]);
}

export function overlayDocument(shell: Shell, welcome: string): DocumentData {
  return toDocument("lume-overlay", [
    // Only a section may sit at the top; this one has no height of its own.
    section("Section", { gap: "none", section: { shape: "bare", width: "full", spacingTop: "none", spacingBottom: "none", entrance: "none" } }, [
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
        labels: { placeholder: shell.chat.placeholder, send: shell.chat.send, close: shell.chat.close },
      }),
    ]),
  ]);
}
