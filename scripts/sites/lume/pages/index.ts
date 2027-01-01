import type { DocumentData } from "@qubo/blocks";
import { block, section } from "../../lib/build";
import { home } from "./home";
import { clinicScreen, maintenance, notFound, pwa } from "./app-screens";
import { article, blog } from "./blog";
import { overLume } from "./over-lume";
import { booking } from "./booking";
import { contact } from "./contact";
import { consultGuidelines } from "./consult-guidelines";
import { treatment } from "./behandeling-gentlemax";
import { laserRemoval } from "./laser-removal";
import { faq } from "./faq";
import { toDocument } from "../document";
import type { MediaKit } from "../media";
import { pricing } from "./pricing";

export type PageBuild = (kit: MediaKit) => Promise<DocumentData> | DocumentData;

/**
 * Finished pages by slug; the ones in `TEMPLATES` fill a template. A page listed here is
 * rebuilt on every run. The others get a placeholder once and are then left alone.
 */
export const builders: Record<string, PageBuild> = { "laser-removal": laserRemoval, "behandeling-gentlemax": treatment, "over-lume": overLume, pricing, booking, contact, "consult-guidelines": consultGuidelines, faq, home, blog, article, pwa, "clinic-screen": clinicScreen, maintenance, not_found: notFound };

/** Builders that fill a template and not a page. */
export const TEMPLATES = ["home", "blog", "article", "maintenance", "not_found"];

/** What the TV in the clinic plays; the address `screen` itself belongs to the system. */
export const SCREEN_PAGE = "clinic-screen";

/** Every page the navigation, the app and the redirects point at. The blog comes from its templates. */
export const PAGES = ["behandeling-gentlemax", "laser-removal", "booking", "pricing", "over-lume", "faq", "contact", "consult-guidelines", "pwa", SCREEN_PAGE];

/** One tall cream card, enough to check the shell around it. */
export const placeholder = (slug: string, title: string): DocumentData =>
  toDocument(`lume-${slug}`, [
    section("Section", { align: "center", minHeight: "75vh", section: { scheme: "cream", anchorId: "hero", background: { surface: "waves-subtle-both" } } }, [block("Heading", { text: title, level: "h1", size: "6" })]),
    section("Section", { align: "center", minHeight: "75vh", section: { scheme: "beige" } }, [block("Heading", { text: title, size: "5" })]),
  ]);
