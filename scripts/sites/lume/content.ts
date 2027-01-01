import { join } from "node:path";

/** Customer content stays in `.private/`; this is the only module that knows where. */
export const ROOT = join(import.meta.dir, "../../..");
export const CONTENT = process.env.LUME_CONTENT || join(ROOT, ".private/lume/content");
export const FONTS = process.env.LUME_FONTS || join(CONTENT, "../fonts");
/** WebM copies of the intro videos and its poster, made once from the live MP4s. */
export const VIDEO = process.env.LUME_VIDEO || join(CONTENT, "../video");

export type PageLabel = { label: string; page: string };

/** Labels and facts that are not in the page files. */
export type Shell = {
  siteName: string;
  organizationName: string;
  nav: (PageLabel & { bar: boolean; breakBefore?: boolean })[];
  cta: PageLabel;
  menuButton: string;
  intro: PageLabel[];
  footer: { instagram: string; tiktok: string; terms: string; termsPage: string; lines: string[] };
  nudge: { text: string; pages: string[] };
  chat: { title: string; status: string; launcher: string; placeholder: string; send: string; close: string; labels: Record<string, string> };
  consent: { title: string; body: string; rejectAll: string; acceptAll: string; save: string; policy: string } & Record<"necessary" | "functional" | "analytics", [label: string, help: string]>;
  business: {
    legalName: string;
    vatNumber: string;
    companyNumber: string;
    line1: string;
    postalCode: string;
    city: string;
    country: string;
    phone: string;
    email: string;
    type: string;
    social: string[];
    openingHours: { days: ("mo" | "tu" | "we" | "th" | "fr" | "sa" | "su")[]; opens: string; closes: string }[];
  };
  integrations: Record<string, Record<string, unknown>>;
  redirects: Record<string, string>;
};

/** One captured live page. */
export type LivePage = { path: string; title: string; description: string; sections: { name: string; texts?: { tag: string; text: string; random?: boolean }[]; links?: { label: string; href?: string }[]; images?: { src: string; alt: string }[] }[] };

export const readText = (path: string) => Bun.file(join(CONTENT, path)).text();
export const readJson = <T>(path: string): Promise<T> => Bun.file(join(CONTENT, path)).json();
export const readShell = () => readJson<Shell>("shell.json");
export const readPage = (slug: string) => readJson<LivePage>(`pages/${slug.replaceAll("/", "_")}.json`);

export const pageLink = (slug: string) => ({ kind: "page" as const, value: slug });
