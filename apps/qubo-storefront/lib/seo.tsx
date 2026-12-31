import type { Metadata } from "next";
import type { CategoryNode, PostDetail, ProductDetail } from "@qubo/storefront";
import { activeModes, resolveRoleColor, toHex } from "@qubo/stylekit";
import { appIconUrl } from "./app";
import { tidyName } from "./names";
import type { Storefront } from "./site";

/**
 * Structured data (schema.org JSON-LD) and title rules, the same for every
 * site. Everything here reads what the merchant filled in under Settings:
 * nothing is invented, missing fields are simply left out.
 */

export type Crumb = { name: string; path: string };

/** The site-wide title: Settings meta title, else the site name. Also the suffix of every page title. */
export const siteTitle = (sf: Storefront) => sf.seo.title || sf.site.name;

/** Plain text for descriptions: tags stripped, whitespace folded, cut at a word boundary. */
export function plainText(html: string | null | undefined, max = 300): string | undefined {
  if (!html) return undefined;
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return undefined;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = text[max] === " " ? max : cut.lastIndexOf(" ");
  return `${text.slice(0, end > max - 40 ? end : max - 1)}…`;
}

/** "Home" in the site's language, for the first breadcrumb. */
export function homeLabel(locale: string) {
  const lang = locale.split("-")[0];
  return lang === "fr" ? "Accueil" : lang === "nl" ? "Home" : lang === "de" ? "Startseite" : "Home";
}

const absolute = (sf: Storefront, url: string | undefined | null) => (url ? new URL(url, sf.origin).toString() : undefined);

const compact = <T extends Record<string, unknown>>(obj: T): T => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== "")) as T;

export function JsonLd({ data }: { data: object | object[] }) {
  // "<" is escaped so no value can close the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** Pathname test: media URLs keep their extension, with or without a query. */
const isSvg = (url: string | undefined): url is string => Boolean(url && /\.svg$/i.test(url.split(/[?#]/)[0]!));

/** The primary colour as hex, which Safari paints a pinned tab's mask icon with. */
function primaryHex(sf: Storefront) {
  const scheme = sf.theme?.schemes.find((s) => s.id === sf.theme?.defaultScheme) ?? sf.theme?.schemes[0];
  if (!sf.theme || !scheme) return undefined;
  const color = resolveRoleColor(sf.theme, scheme, activeModes(sf.theme)[0] ?? "light", "primary");
  return color ? toHex(color) : undefined;
}

/** Head tags every page of a site shares, whatever its content. */
export function siteHead(sf: Storefront): Pick<Metadata, "icons" | "referrer" | "applicationName" | "appleWebApp" | "other"> {
  const brand = sf.theme?.brand;
  const mark = brand?.mark?.url;
  const icon = brand?.favicon?.url || mark;
  const app = sf.app;
  const touch = appIconUrl(sf, "apple-180") || mark || icon;
  return {
    ...(app
      ? {
          applicationName: app.name,
          appleWebApp: { capable: app.display !== "browser", title: app.shortName, statusBarStyle: app.statusBar },
          // iOS before 17.4 only knows this name; Next writes the newer one.
          ...(app.display === "browser" ? {} : { other: { "apple-mobile-web-app-capable": "yes" } }),
        }
      : {}),
    icons: icon || touch ? { icon, apple: touch, other: isSvg(mark) ? [{ rel: "mask-icon", url: mark, color: primaryHex(sf) }] : undefined } : undefined,
    referrer: "strict-origin-when-cross-origin",
  };
}

const sameAs = (sf: Storefront) => (sf.business.socialProfiles?.length ? sf.business.socialProfiles : undefined);

const organizationId = (sf: Storefront) => `${sf.origin}/#organization`;

const dayName: Record<string, string> = { mo: "Monday", tu: "Tuesday", we: "Wednesday", th: "Thursday", fr: "Friday", sa: "Saturday", su: "Sunday" };

function postalAddress(sf: Storefront) {
  const a = sf.business.address;
  if (!a) return undefined;
  return compact({
    "@type": "PostalAddress",
    streetAddress: [a.line1, a.line2].filter(Boolean).join(", ") || undefined,
    postalCode: a.postalCode,
    addressLocality: a.city,
    addressCountry: a.country,
  });
}

/** Who publishes the site. Always emitted; the legal entity fields appear once they are filled in. */
export function organizationLd(sf: Storefront) {
  const brand = sf.theme?.brand;
  return compact({
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": organizationId(sf),
    name: sf.site.name,
    legalName: sf.business.legalName,
    url: `${sf.origin}/`,
    logo: absolute(sf, brand?.logo?.url || brand?.mark?.url),
    telephone: sf.business.phone,
    email: sf.business.email,
    vatID: sf.business.vatNumber,
    taxID: sf.business.companyNumber,
    address: postalAddress(sf),
    sameAs: sameAs(sf),
  });
}

export function webSiteLd(sf: Storefront) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${sf.origin}/#website`,
    name: sf.site.name,
    url: `${sf.origin}/`,
    inLanguage: sf.locale,
    publisher: { "@id": organizationId(sf) },
  };
}

/** The physical place: only when there is an address, since that is what makes it local. */
export function localBusinessLd(sf: Storefront) {
  const b = sf.business;
  if (!b.address) return null;
  const brand = sf.theme?.brand;
  return compact({
    "@context": "https://schema.org",
    "@type": b.type || "LocalBusiness",
    "@id": `${sf.origin}/#business`,
    name: sf.site.name,
    url: `${sf.origin}/`,
    image: absolute(sf, brand?.ogImage?.url || brand?.logo?.url),
    telephone: b.phone,
    email: b.email,
    priceRange: b.priceRange,
    address: postalAddress(sf),
    geo: b.geo ? { "@type": "GeoCoordinates", latitude: b.geo.latitude, longitude: b.geo.longitude } : undefined,
    openingHoursSpecification: b.openingHours.length
      ? b.openingHours.map((rule) => ({
          "@type": "OpeningHoursSpecification",
          dayOfWeek: rule.days.map((d) => dayName[d] ?? d),
          opens: rule.opens,
          closes: rule.closes,
        }))
      : undefined,
    sameAs: sameAs(sf),
    parentOrganization: { "@id": organizationId(sf) },
  });
}

/** The rating of the place on Google, added to the business (or the organisation while it has no address). Null without a rating. */
export function ratingLd(sf: Storefront, google: { rating: number | null; count: number } | null) {
  if (!google?.rating || !google.count) return null;
  const located = Boolean(sf.business.address);
  return {
    "@context": "https://schema.org",
    "@type": located ? sf.business.type || "LocalBusiness" : "Organization",
    "@id": located ? `${sf.origin}/#business` : organizationId(sf),
    name: sf.site.name,
    aggregateRating: { "@type": "AggregateRating", ratingValue: google.rating, reviewCount: google.count, bestRating: 5 },
  };
}

/** Site-wide graph for the layout: organisation, website and (when located) the business. */
export function siteLd(sf: Storefront) {
  return [organizationLd(sf), webSiteLd(sf), localBusinessLd(sf)].filter((n): n is NonNullable<typeof n> => Boolean(n));
}

export function breadcrumbLd(sf: Storefront, crumbs: Crumb[]) {
  const items = [{ name: homeLabel(sf.locale), path: sf.basePath || "/" }, ...crumbs.map((c) => ({ ...c, path: `${sf.basePath}${c.path}` }))];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${sf.origin}${c.path}` })),
  };
}

/** Category ancestry as breadcrumbs, root first. */
export function categoryCrumbs(categories: CategoryNode[], slug: string): Crumb[] {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const byId = new Map(categories.map((c) => [c.id, c]));
  const chain: Crumb[] = [];
  let node = bySlug.get(slug);
  for (let guard = 0; node && guard < 20; guard++) {
    chain.unshift({ name: node.name, path: `/collections/${encodeURIComponent(node.slug)}` });
    node = node.parentId ? byId.get(node.parentId) : undefined;
  }
  return chain;
}

export function articleLd(sf: Storefront, post: PostDetail) {
  const url = `${sf.origin}${sf.basePath}/blog/${encodeURIComponent(post.slug)}`;
  return compact({
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: post.title,
    description: plainText(post.metaDescription || post.excerpt || post.bodyHtml, 300),
    image: absolute(sf, post.cover?.url),
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    author: { "@id": organizationId(sf) },
    publisher: { "@id": organizationId(sf) },
    mainEntityOfPage: url,
    url,
    inLanguage: post.locale,
    articleSection: post.categories[0]?.name,
    keywords: post.tags.length ? post.tags.join(", ") : undefined,
  });
}

export function productLd(sf: Storefront, product: ProductDetail) {
  const name = tidyName(product.name);
  const url = `${sf.origin}${sf.basePath}/products/${encodeURIComponent(product.slug)}`;
  const inStock = (available: number | null) => (available === null || available > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock");
  const variants = product.variants.length ? product.variants : [{ id: product.id, name: null, sku: null, available: null, price: product.basePrice, priceSource: "base" as const }];
  const prices = variants.map((v) => Number(v.price)).filter((n) => Number.isFinite(n));
  const offers =
    variants.length === 1
      ? compact({
          "@type": "Offer",
          url,
          price: variants[0]!.price,
          priceCurrency: sf.site.currency,
          availability: inStock(variants[0]!.available),
          sku: variants[0]!.sku,
          seller: { "@id": organizationId(sf) },
        })
      : {
          "@type": "AggregateOffer",
          url,
          lowPrice: String(Math.min(...prices)),
          highPrice: String(Math.max(...prices)),
          priceCurrency: sf.site.currency,
          offerCount: variants.length,
          availability: variants.some((v) => v.available === null || (v.available ?? 0) > 0) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          seller: { "@id": organizationId(sf) },
        };
  return compact({
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name,
    description: plainText(product.description, 500),
    image: product.images.length ? product.images.map((i) => absolute(sf, i.url)) : undefined,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    sku: product.variants.length === 1 ? (product.variants[0]?.sku ?? undefined) : undefined,
    category: product.categories[0]?.name,
    url,
    offers,
  });
}
