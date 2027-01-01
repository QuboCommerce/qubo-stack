import type { DocumentData } from "@qubo/blocks";
import { block, section, type Block } from "../../lib/build";
import { pageLink, readJson, readShell } from "../content";
import { breaks, pageCopy, paragraph } from "../copy";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { full, onCanvas, px, spotlight } from "./treatment-parts";

/** Salonized's public id of the clinic, the same as on the booking page. */
const COMPANY_ID = "AJt97kNwtmNwoKtaGUE7vnoT";

/** The pages that stand on their own: the installed app, the TV in the clinic, and the two the system shows by itself. */

type SystemCopy = { maintenance: { title: string }; notFound: { title: string; text: string; home: string; contact: string } };
const systemCopy = () => readJson<SystemCopy>("system.json");

const logo = (kit: MediaKit, alt: string, width: number, tune: Record<string, unknown> = {}): Block =>
  block("Image", { image: { ...kit.get("/branding/lume-cream-soon.svg"), alt }, fit: "contain", radius: { step: "none" }, link: pageLink("home"), tune: { base: { width: px(width), ...tune } } });

/** The start page of the installed app: logo and booking, no header or footer. */
export async function pwa(kit: MediaKit): Promise<DocumentData> {
  const copy = (await pageCopy("pwa"))("app");
  const bare = { shape: "bare", width: "full", entrance: "none", spacingTop: "none", spacingBottom: "none" };
  // One light behind both sections, which stand in the middle of the screen from the medium width.
  const css = `
padding-top: 40px;
&::before { content: ""; position: absolute; z-index: -1; inset: 0 0 auto; height: 100vh; ${spotlight("center", 0.5)} }
@media (min-width: 768px) { padding-top: max(40px, calc((100vh - 368px) / 2)); }`;
  return toDocument(
    "lume-pwa",
    [
      section("Section", { align: "top", gap: "none", section: { ...bare, scheme: "canvas", anchorId: "app" }, css }, [
        logo(kit, (await readShell()).siteName, 150),
        block("Text", { body: paragraph(copy.text("p")), size: "-1", weight: "500", tracking: "wide", align: "center", tune: { base: { mb: 16 } } }),
      ]),
      section("Booking", {
        header: { title: "", intro: "", eyebrow: "" },
        provider: "salonized",
        account: COMPANY_ID,
        mode: "widget",
        fallbackLabel: copy.text("a"),
        fallbackLink: { kind: "url", value: copy.link("https://lume-2.salonized.com").href },
        height: px(249),
        border: false,
        section: { ...bare, anchorId: "widget" },
        tune: { base: { mt: 48, mb: 24, ml: 16, mr: 16 }, md: { width: full, maxWidth: px(800), ml: "auto", mr: "auto" } },
      }),
    ],
    { kind: "app" },
  );
}

/** What the TV in the clinic plays. */
export async function clinicScreen(kit: MediaKit): Promise<DocumentData> {
  const copy = (await pageCopy("screen"))("screen");
  // A sand tone between two theme colours, as on the live TV.
  const warmSand = "background: radial-gradient(circle, rgb(162 121 96 / 0.3), transparent 70%), rgb(204 188 169) !important;";
  // Letter spacing beyond the widest step, and body size on a phone.
  const wideCaps = "letter-spacing: 0.1em; line-height: 24px !important; font-size: 16px !important; @media (min-width: 768px) { font-size: 24px !important; line-height: 32px !important; }";
  return toDocument(
    "lume-screen",
    [
      section("Section", { align: "center", gap: "none", minHeight: "100vh", section: { ...onCanvas, spacingTop: "none", spacingBottom: "none", entrance: "none", anchorId: "screen" }, css: warmSand }, [
        logo(kit, (await readShell()).siteName, 300, { mt: 32, mb: 32 }),
        block("Heading", { text: copy.text("h1"), level: "h1", size: "3", font: "body", weight: "400", align: "center", css: wideCaps }),
      ]),
    ],
    { kind: "screen" },
  );
}

/** Shown to visitors while the site is closed. */
export async function maintenance(kit: MediaKit): Promise<DocumentData> {
  const { title } = (await systemCopy()).maintenance;
  // Beige running down into brown, which no theme surface has, with a light behind the logo.
  const dusk = "background: radial-gradient(circle 180px at 50% calc(50% - 80px), rgb(250 241 226 / 0.3), transparent), linear-gradient(180deg, #D6CBBF, #A27960) !important;";
  return toDocument(
    "lume-maintenance",
    [
      section("Section", { align: "center", gap: "none", minHeight: "100vh", section: { ...onCanvas, entrance: "none", anchorId: "maintenance" }, css: dusk }, [
        logo(kit, (await readShell()).siteName, 200, { mb: 88 }),
        block("Heading", { text: title, level: "h1", size: { base: "3", md: "4" }, weight: "500", italic: "on", tracking: "wide", align: "center", breaks: breaks(title, { base: [5] }) }),
      ]),
    ],
    { kind: "app" },
  );
}

/** Shown for an address that has no page. */
export async function notFound(): Promise<DocumentData> {
  const copy = (await systemCopy()).notFound;
  return toDocument(
    "lume-not-found",
    [
      section("Section", { align: "center", gap: "md", minHeight: "75vh", section: { ...onCanvas, spacingTop: "4xl", spacingBottom: "3xl", entrance: "none", anchorId: "not-found" }, css: "background-image: radial-gradient(closest-side, rgb(162 121 96 / 0.5), transparent);" }, [
        block("Heading", { text: "404", level: "p", size: { base: "6", md: "7" }, weight: "600", italic: "on", align: "center" }),
        block("Heading", { text: copy.title, level: "h1", size: { base: "4", md: "5" }, weight: "500", shadow: "soft", align: "center" }),
        block("Text", { body: paragraph(copy.text), size: { base: "0", md: "1" }, tone: "90", align: "center" }),
        block("Stack", { direction: { base: "column", sm: "row" }, gap: "sm", align: "center" }, [
          block("Button", { label: copy.home, link: pageLink("home"), buttonStyle: "shine", size: "lg" }),
          block("Button", { label: copy.contact, link: pageLink("contact"), emphasis: "link", size: "lg" }),
        ]),
      ]),
    ],
    { headerTone: "light" },
  );
}
