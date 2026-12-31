/**
 * Wire types for the Qubo API.
 *
 * Deliberately hand-written rather than inferred from the Elysia app, so a
 * Next.js storefront never has to pull Bun types into its build. If these
 * drift from packages/api, the contract tests in that package should fail
 * before a storefront does.
 */
import type { PublicApp } from "@qubo/shared/app";
import type { PublicConsent } from "@qubo/shared/consent";

export type PriceSource =
  | "price-list-variant"
  | "price-list-product"
  | "variant"
  | "base";

/** Preset a Site was created from; mirrors the `site_type` enum in @qubo/db. */
export type SiteType = "store" | "services" | "business" | "editorial" | "custom";

export type SiteSummary = {
  id: string;
  slug: string;
  name: string;
  type: SiteType;
  currency: string;
  locale: string;
  organizationId: string;
  capabilities: string[];
};

export type CategoryNode = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  position: number;
  description?: string | null;
  /** Products directly in this category (not its children). */
  productCount?: number;
};

/** A published collection (rules or hand-picked products) with its own page at `/collections/<slug>`. */
export type CollectionSummary = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** Image URL, used as the social share image. */
  image: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  /** Non-archived products the collection matches. */
  productCount: number;
};

export type CollectionsResponse = {
  site: string;
  collections: CollectionSummary[];
};

export type ProductListItem = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  brand: string | null;
  image: string | null;
  compareAtPrice: string | null;
  price: string;
  priceSource: PriceSource;
};

export type ProductVariantDetail = {
  id: string;
  name: string | null;
  sku: string | null;
  available: number | null;
  price: string;
  priceSource: PriceSource;
};

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  brand: string | null;
  basePrice: string;
  compareAtPrice: string | null;
  images: { url: string; alt: string | null }[];
  variants: ProductVariantDetail[];
  metaTitle: string | null;
  metaDescription: string | null;
  /** Categories this product sits in; the first one is the breadcrumb parent. */
  categories: { name: string; slug: string }[];
};

export type ProductListResponse = {
  site: string;
  currency: string;
  /** Products matching the filters, across every page. */
  total: number;
  offset: number;
  /** With `q`: slug of the one product whose reference (SKU) is exactly the query, else null. */
  exact?: string | null;
  products: ProductListItem[];
};

export type ProductDetailResponse = {
  site: string;
  currency: string;
  product: ProductDetail;
};

export type CategoriesResponse = {
  site: string;
  categories: CategoryNode[];
};

/** A Puck document as stored by Studio (opaque to this package). */
export type RenderDocument = {
  root: { props?: Record<string, unknown> };
  content: { type: string; props: Record<string, unknown> }[];
  zones?: Record<string, { type: string; props: Record<string, unknown> }[]>;
};

/** Studio template kinds (mirrors `resource_kind` in @qubo/db). */
export type TemplateKind =
  | "home"
  | "page"
  | "search"
  | "product"
  | "collection"
  | "collection_list"
  | "cart"
  | "account"
  | "not_found"
  | "password"
  | "maintenance"
  | (string & {});

export type Weekday = "mo" | "tu" | "we" | "th" | "fr" | "sa" | "su";
/** Same times on each listed day, "HH:MM" 24h. */
export type OpeningHoursRule = { days: Weekday[]; opens: string; closes: string };

/** Who runs the site: organisation identity plus the site's public contact details. */
export type SiteBusiness = {
  legalName: string | null;
  companyNumber: string | null;
  vatNumber: string | null;
  phone: string | null;
  email: string | null;
  address: { line1: string | null; line2: string | null; postalCode: string | null; city: string | null; country: string | null } | null;
  openingHours: OpeningHoursRule[];
  geo: { latitude: number; longitude: number } | null;
  /** schema.org type, e.g. "Store". Null = LocalBusiness. */
  type: string | null;
  /** Free text such as "€€" or "€50 to €200". */
  priceRange: string | null;
  /** Full URLs of the business's own profiles elsewhere. */
  socialProfiles: string[];
};

export type LayoutResponse = {
  site: SiteSummary;
  /** Site-wide title and description; the title is also the suffix of every page title. */
  seo: { title: string | null; description: string | null };
  business: SiteBusiness;
  header: RenderDocument | null;
  footer: RenderDocument | null;
  /** What floats over every page (back to top, bars). Null while the site has none. */
  overlay?: RenderDocument | null;
  /** Published theme JSON (validated by @qubo/stylekit on the storefront). */
  theme: unknown;
  /** Maintenance mode from site settings; `active` already accounts for `endsAt`. */
  maintenance?: { active: boolean; message: string | null; endsAt: string | null };
  /** Languages the storefront serves: the primary one plus every published secondary locale. */
  locales: { locale: string; isPrimary: boolean }[];
  /** The chat's AI assistant, in the requested language. Absent while the site runs plain live chat. */
  assistant?: ChatAssistant;
  /** Cookie banner in the requested language. Absent while the site has none. */
  consent?: PublicConsent;
  /** The site as an installable app, in the requested language. Absent while it is switched off. */
  app?: PublicApp;
  /** Public booking account per provider. Only sent for sites with online booking. */
  booking?: { salonized?: string };
  /** Measurement ids per hostname. Only sent together with `consent`. */
  analytics?: { ga4: { hostname: string; id: string }[] };
};

export type ChatAssistant = { name: string; greeting: string | null; disclaimer: string | null; /** Visitors get a "Talk to a person" button. */ onRequest: boolean };

export type CheckoutRequest = {
  items: { variantId: string; quantity: number }[];
  /** Origin Stripe returns to; must be a host that serves this site. */
  returnOrigin: string;
  /** Discount code; refused codes fail the checkout with `discount_refused`. */
  code?: string;
};

export type CheckoutResponse = { url: string };

export type DiscountCheckRequest = { code: string; items: { variantId: string; quantity: number }[] };

export type DiscountCheckResponse =
  | { ok: true; code: string; type: "PERCENTAGE" | "FIXED_AMOUNT" | "FREE_SHIPPING"; amount: string; freeShipping: boolean; subtotal: string }
  | { ok: false; reason: string };

export type TemplateResponse = { documentId: string; data: RenderDocument };

export type PageResponse = {
  documentId: string;
  /** Slug in the requested locale; differs from the URL when an old primary slug was used. */
  slug: string;
  /** Slug per served locale, for hreflang alternates and the language switch. */
  slugs: Record<string, string>;
  title: string;
  metaTitle: string | null;
  metaDescription: string | null;
  data: RenderDocument;
};

export type ScreenOrientation = "landscape" | "portrait";

/** What an in-venue screen plays right now. Only published content. */
export type ScreenResponse = {
  documentId: string;
  orientation: ScreenOrientation;
  version: string;
  data: RenderDocument;
  theme: unknown;
};

/** `version` changes with whatever the screen plays; null while nothing is published on it. */
export type ScreenStateResponse = { name: string; orientation: ScreenOrientation; version: string | null };

/** Verified public domains; `primary` is the canonical host (null = none verified). */
export type DomainsResponse = { primary: string | null; verified: string[] };

export type SitemapEntry = { slug: string; updatedAt: string };

export type SitemapResponse = {
  products: SitemapEntry[];
  categories: SitemapEntry[];
  /** Published collections. */
  collections: SitemapEntry[];
  /** Published pages (home excluded), ordered by title, with translated slug/title per secondary locale. `kind` is sent unless it is an ordinary page. */
  pages: (SitemapEntry & { title: string; kind?: string; locales: Record<string, { slug?: string; title?: string }> })[];
  /** Published blog posts, newest first, each in one language. Empty without the `blog` capability. */
  posts: (SitemapEntry & { title: string; locale: string })[];
};

export type RedirectResponse = { to: string; status: number };

export type PostImage = { assetId: string | null; url: string; width: number | null; height: number | null; alt: string };

export type PostCategoryRef = { id: string; name: string; slug: string };

export type PostSummary = {
  id: string;
  slug: string;
  locale: string;
  title: string;
  excerpt: string | null;
  /** `DRAFT` only comes back in a site preview or with a post preview token. */
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  cover: PostImage | null;
  categories: PostCategoryRef[];
  tags: string[];
  readingMinutes: number | null;
  publishedAt: string | null;
  updatedAt: string;
};

export type PostDetail = PostSummary & {
  /** Sanitised HTML; may hold `page:<slug>` and `product:<slug>` links. */
  bodyHtml: string | null;
  gallery: PostImage[];
  metaTitle: string | null;
  metaDescription: string | null;
};

export type PostListResponse = { posts: PostSummary[]; total: number; page: number; limit: number; pageCount: number };

/** Reviews of the site's place on Google; null without a Google source, or when Google never answered. */
export type GoogleReviewsResponse = {
  google: {
    /** Average over all `count` reviews on Google, not only the ones listed. */
    rating: number | null;
    count: number;
    reviews: { author: string; text: string; rating: number; publishedAt: string | null }[];
  } | null;
};

export type PostListParams = {
  page?: number;
  /** 1 to 50, default 12. */
  limit?: number;
  /** Category slug. */
  category?: string;
  tag?: string;
  locale?: string;
  /** Slug of a post: leaves it out and puts posts sharing a category first. */
  related?: string;
};
