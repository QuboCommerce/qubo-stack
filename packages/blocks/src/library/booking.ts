import type { ConsentChoice } from "../core";
import { embedOf } from "./elements";

/**
 * Booking tools the `Booking` section can show. One entry per provider: what a
 * visitor agrees to, and where each mode loads from. Addresses are built here
 * from a checked account, never taken from the page as they are.
 */

export const bookingProviders = [
  { value: "salonized", label: "Salonized" },
  { value: "calendly", label: "Calendly" },
  { value: "url", label: "Other address" },
] as const;
export type BookingProvider = (typeof bookingProviders)[number]["value"];
export type BookingMode = "widget" | "services" | "link";

/** Public account per provider from Settings > Integrations, for sections without their own. */
export type BookingAccounts = { salonized?: string };

/** A widget that a script of the provider builds in place; `runtime/booking.ts` starts it. */
export type BookingWidget = { provider: "salonized"; script: string; company: string };

export type BookingPlan = {
  name: string;
  consent: ConsentChoice;
  /** The provider's own page, for visitors who do not load the embed. */
  link: string | null;
  frame?: string;
  widget?: BookingWidget;
};

type Request = { account: string; mode: BookingMode; accounts: BookingAccounts };

export const SALONIZED_LOADER = "https://static-widget.salonized.com/loader.js";

/** `lume-2` opens the salon's pages; the widget only answers to the company id, which has capitals. */
export function salonizedAccount(raw: string): { subdomain?: string; company?: string } {
  const value = raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.salonized\.com$/i, "");
  if (/^[a-z0-9][a-z0-9-]{0,62}$/.test(value)) return { subdomain: value };
  return /^[A-Za-z0-9]{8,64}$/.test(value) ? { company: value } : {};
}

const calendlyPath = (raw: string) => {
  const path = raw
    .trim()
    .replace(/^(https?:\/\/)?((www\.)?calendly\.com\/)?/i, "")
    .replace(/[?#].*$/, "")
    .replace(/^\/+|\/+$/g, "");
  return /^[\w-]+(\/[\w-]+)*$/.test(path) ? path : null;
};

const providers: Record<BookingProvider, (request: Request) => BookingPlan | null> = {
  salonized({ account, mode, accounts }) {
    const own = salonizedAccount(account);
    const subdomain = own.subdomain ?? salonizedAccount(accounts.salonized ?? "").subdomain;
    const { company } = own;
    if (!subdomain && !company) return null;
    const link = subdomain ? `https://${subdomain}.salonized.com/` : `https://widget.salonized.com/widget?company=${company}`;
    const plan: BookingPlan = { name: "Salonized", consent: "functional", link };
    if (mode === "link") return plan;
    // Each account name opens one of the two embeds, so the other mode falls back to the one that works.
    if (company && (mode === "widget" || !subdomain)) return { ...plan, widget: { provider: "salonized", script: SALONIZED_LOADER, company } };
    return { ...plan, frame: `https://${subdomain}.salonized.com/services?layout=embed` };
  },
  calendly({ account, mode }) {
    const path = calendlyPath(account);
    if (!path) return null;
    const link = `https://calendly.com/${path}`;
    return { name: "Calendly", consent: "functional", link, ...(mode === "link" ? {} : { frame: link }) };
  },
  url({ account, mode }) {
    let url: URL;
    try {
      url = new URL(account.trim());
    } catch {
      return null;
    }
    if (url.protocol !== "https:") return null;
    // Only the hosts the Embed block allows are framed; any other address is a link.
    const embed = mode === "link" ? null : embedOf(url.href);
    return { name: embed?.provider ?? url.hostname, consent: embed?.consent ?? "functional", link: url.href, ...(embed ? { frame: embed.src } : {}) };
  },
};

/** What a section shows, or null when no usable account is known. */
export const bookingPlan = (provider: BookingProvider, request: Request): BookingPlan | null => providers[provider](request);
