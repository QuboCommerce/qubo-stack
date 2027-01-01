import type { Theme } from "@qubo/stylekit";
import { createElement, type ElementType } from "react";
import { linkActions, type LinkValue, type MediaValue } from "./fields";

export const siteTypes = ["store", "services", "business", "editorial", "custom"] as const;
export type SiteType = (typeof siteTypes)[number];

/**
 * Feature flags a site has switched on. Blocks declare the capabilities they
 * need; the editor hides blocks whose capabilities are missing.
 */
export const capabilities = ["commerce", "catalog", "booking", "leads", "blog", "accounts", "locales"] as const;
export type Capability = (typeof capabilities)[number];

export type AssetInfo = {
  url: string;
  width?: number;
  height?: number;
  alt?: string;
  mime?: string;
  blurDataUrl?: string;
};

/**
 * What the merchant typed under Settings > Business & SEO, so a block can show it without asking
 * again. Set by the storefront only: a block needs a fallback for the editor canvas.
 */
export type BusinessFacts = {
  legalName: string | null;
  phone: string | null;
  email: string | null;
  address: { line1: string | null; line2: string | null; postalCode: string | null; city: string | null; country: string | null } | null;
  openingHours: { days: string[]; opens: string; closes: string }[];
  geo: { latitude: number; longitude: number } | null;
  priceRange: string | null;
  socialProfiles: string[];
};

/** What a visitor can agree to or refuse. */
export type ConsentChoice = "functional" | "analytics" | "marketing";
type ConsentLabels = Record<"necessary" | ConsentChoice, string>;

/** The site as an installable app, in the language being rendered (Settings > App). */
export type AppInfo = {
  /** On the install sheet; the short name is what stands under the icon. */
  name: string;
  shortName: string;
  /** The icon as a home screen shows it. */
  icon?: string;
  texts: Record<"title" | "body" | "install" | "installed" | "shareIphone" | "shareIpad" | "shareBrowser" | "addHome" | "confirm" | "mac" | "menu" | "openFirst" | "unsupported" | "copyLink", string>;
};

/** Cookie banner of the site, in the language being rendered (Settings > Privacy). */
export type ConsentInfo = {
  /** Changes with the categories in use; a stored choice for another version is asked again. */
  version: string;
  categories: ConsentChoice[];
  style: "bar" | "card" | "modal";
  position: "bottom-start" | "bottom" | "bottom-end" | "top";
  policyLink: LinkValue | null;
  texts: {
    title: string;
    body: string;
    acceptAll: string;
    rejectAll: string;
    customise: string;
    save: string;
    categoryLabels: ConsentLabels;
    categoryHelp: ConsentLabels;
    placeholderTitle: string;
    placeholderBody: string;
    placeholderButton: string;
  };
  /** Google Analytics id for this host; loads once the visitor agrees to `analytics`. */
  ga4?: string | null;
};

/**
 * Everything a block may need at render time, passed as Puck `metadata` so it
 * works identically in the editor canvas and in RSC. Plain data only.
 */
export type RenderMetadata = {
  site?: { id: string; type: SiteType; capabilities: Capability[]; name?: string; currency?: string; locale?: string; business?: BusinessFacts };
  locale?: string;
  /** URL prefix of the locale being rendered (`/nl`); empty for the primary language. */
  basePath?: string;
  /** Path of the page being rendered, language prefix included. Set by the storefront only; marks the current link. */
  path?: string;
  /** The page's own choice for the header's text colour; wins over the header's `tone`. */
  headerTone?: "light" | "dark";
  /** Every published language of the site, with the current page's URL in each; drives the header switch. */
  locales?: LocaleLink[];
  theme?: Theme;
  /** Preview light/dark for dual-mode themes (Studio toggle). */
  mode?: "light" | "dark" | "system";
  /** assetId → delivery info, prefetched from `collectAssetIds()`. */
  assets?: Record<string, AssetInfo>;
  /** `page:about` / `product:slug` → href; unresolved links fall back to conventions. */
  links?: Record<string, string>;
  /** Pre-loaded data for dynamic blocks, keyed by node id. */
  data?: Record<string, unknown>;
  /** The site's AI assistant, when it answers in the live chat. */
  assistant?: { name: string; greeting: string | null; disclaimer: string | null; onRequest: boolean };
  /** Public booking account per provider (Settings > Integrations). Set by the storefront only. */
  booking?: { salonized?: string };
  /** The site's cookie banner. Absent (no banner, or the editor): gated content renders as is. */
  consent?: ConsentInfo;
  /** Set when the site can be installed: the page then carries the install sheet. */
  app?: AppInfo;
  /** Render the theme's first-visit intro. Set by the storefront only. */
  intro?: boolean;
  /** Apply the visitor's stored light/dark choice before first paint (dual themes). Storefront only. */
  rememberMode?: boolean;
  /** Render with schema placeholders instead of content (component inspector). */
  blueprint?: boolean;
};

export type LocaleLink = { locale: string; label: string; href: string; current: boolean };

export type BlockContext = {
  id: string;
  isEditing: boolean;
  metadata: RenderMetadata;
  /** The editor's handle on the node's root element. Set in the Studio canvas only. */
  dragRef?: ((element: Element | null) => void) | null;
  /** The node has a fine-tune or a CSS box, so its root carries the node attribute on the storefront too. */
  tuned?: boolean;
};

/**
 * The node handle. Spread it on the one element that is the block's layout item
 * in its parent: the editor selects and drags by it, and the node stylesheet
 * (fine-tune, CSS box) targets it. On the storefront the attribute is written
 * only for tuned nodes, so untouched pages keep their markup.
 */
export type NodeRoot = { ref?: (element: Element | null) => void; "data-qb-node"?: string };

export function nodeRoot(ctx: BlockContext): NodeRoot {
  return {
    ...(ctx.dragRef ? { ref: ctx.dragRef } : {}),
    ...(ctx.id && (ctx.isEditing || ctx.tuned) ? { "data-qb-node": ctx.id } : {}),
  };
}

const slotElements = new Map<string, ElementType>();

/**
 * `nodeRoot` for a block whose root is a slot. A slot forwards `ref` but drops
 * unknown attributes, so the attribute rides on the element the slot renders `as`.
 * One element type per node id, kept so the editor does not remount the slot.
 */
export function slotRoot(ctx: BlockContext): { ref?: (element: Element | null) => void; as?: ElementType } {
  const root = nodeRoot(ctx);
  const id = root["data-qb-node"];
  if (!id) return root.ref ? { ref: root.ref } : {};
  let as = slotElements.get(id);
  if (!as) {
    if (slotElements.size > 5000) slotElements.clear();
    as = (props: Record<string, unknown>) => createElement("div", { ...props, "data-qb-node": id });
    slotElements.set(id, as);
  }
  return { ...(root.ref ? { ref: root.ref } : {}), as };
}

export type ResolvedMedia = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  objectPosition?: string;
};

export function resolveMedia(media: MediaValue | null | undefined, meta: RenderMetadata): ResolvedMedia | null {
  if (!media) return null;
  const asset = media.assetId ? meta.assets?.[media.assetId] : undefined;
  const src = asset?.url ?? media.url;
  if (!src) return null;
  const out: ResolvedMedia = { src, alt: media.alt || asset?.alt || "" };
  const width = asset?.width ?? media.width;
  const height = asset?.height ?? media.height;
  if (width) out.width = width;
  if (height) out.height = height;
  if (media.focal) out.objectPosition = `${Math.round(media.focal.x * 100)}% ${Math.round(media.focal.y * 100)}%`;
  return out;
}

/** A site-internal path under the locale prefix being rendered: `/cart` → `/nl/cart`. */
export function localHref(path: string, meta: RenderMetadata): string {
  const base = meta.basePath ?? "";
  if (!base || !path.startsWith("/") || path.startsWith("//")) return path;
  if (path === "/") return base;
  // Home anchors and queries sit on the prefix itself: `/#faq` → `/nl#faq`.
  return path[1] === "#" || path[1] === "?" ? `${base}${path.slice(1)}` : `${base}${path}`;
}

export function resolveLink(link: LinkValue | null | undefined, meta: RenderMetadata): string | undefined {
  if (!link || !link.value) return undefined;
  const v = link.value.trim();
  const mapped = meta.links?.[`${link.kind}:${v}`];
  if (mapped) return mapped;
  switch (link.kind) {
    case "url":
      return localHref(v, meta);
    case "anchor":
      return v.startsWith("#") ? v : `#${v}`;
    case "email":
      return `mailto:${v}`;
    case "phone":
      return `tel:${v.replace(/[^\d+]/g, "")}`;
    case "page":
      return localHref(v === "home" ? "/" : `/${v.replace(/^\//, "")}`, meta);
    case "product":
      return localHref(`/products/${v}`, meta);
    case "collection":
      return localHref(`/collections/${v}`, meta);
    case "whatsapp":
      return whatsappHref(v, link.arg);
    case "maps":
      return mapsHref(v);
    case "action":
      if (!(linkActions as readonly string[]).includes(v)) return undefined;
      // Where the link goes without JavaScript; "#" is the top of the page.
      return v === "back" ? localHref("/", meta) : "#";
  }
}

/**
 * `aria-current` of a site link: "page" on the page it opens, "true" on a page
 * below it (`/blog` on `/blog/my-post`). The home page only matches itself.
 */
export function currentLink(href: string | undefined, meta: RenderMetadata): "page" | "true" | undefined {
  if (!meta.path || !href || !href.startsWith("/") || href.startsWith("//") || href.includes("#")) return undefined;
  const bare = (v: string) => v.split("?")[0]!.replace(/\/+$/, "") || "/";
  const [to, at] = [bare(href), bare(meta.path)];
  if (to === at) return "page";
  return to !== bare(localHref("/", meta)) && at.startsWith(`${to}/`) ? "true" : undefined;
}

export function whatsappHref(number: string, message?: string): string {
  const digits = number.replace(/\D/g, "").replace(/^00/, "");
  return `https://wa.me/${digits}${message?.trim() ? `?text=${encodeURIComponent(message.trim())}` : ""}`;
}

export const mapsHref = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

type LinkAttributes = { target?: string; rel?: string; role?: string; "data-qb-action"?: string; "data-qb-action-arg"?: string; "data-qb-maps"?: string };

/** Everything a link's `<a>` needs besides its href: the target, and what the site runtime acts on. */
export function linkTarget(link: LinkValue | null | undefined): LinkAttributes {
  if (!link?.value) return link?.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  const value = link.value.trim();
  if (link.kind === "action")
    return {
      "data-qb-action": value,
      ...(link.arg?.trim() ? { "data-qb-action-arg": link.arg.trim() } : {}),
      ...(value === "scroll-top" || value === "back" ? {} : { role: "button" }),
    };
  return {
    ...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {}),
    ...(link.kind === "maps" ? { "data-qb-maps": value } : {}),
  };
}

/**
 * The plain string behind a text prop. In the editor, inline-editable fields
 * arrive as Puck's InlineTextField element carrying the raw `value`.
 */
export function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "props" in value) {
    const inner = (value as { props?: { value?: unknown } }).props?.value;
    if (typeof inner === "string") return inner;
  }
  return value == null ? "" : String(value);
}
