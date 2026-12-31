import { describe, expect, it } from "bun:test";
import type { Storefront } from "./site";
import { builtInThemes } from "@qubo/stylekit";
import { articleLd, breadcrumbLd, categoryCrumbs, localBusinessLd, plainText, productLd, ratingLd, siteHead, siteLd } from "./seo";

const sf = {
  origin: "https://example.test",
  locale: "fr-BE",
  basePath: "",
  site: { id: "s", slug: "ex", name: "Example", type: "store", currency: "EUR", locale: "fr-BE", organizationId: "o", capabilities: [] },
  seo: { title: "Example, matériel horeca", description: null },
  business: { legalName: null, companyNumber: null, vatNumber: null, phone: "+32 2 000 00 00", email: null, address: null, openingHours: [], geo: null, type: "Store", priceRange: null, socialProfiles: [] },
  theme: undefined,
} as unknown as Storefront;

describe("seo", () => {
  it("describes a post in its language, without the fields it lacks", () => {
    const post = {
      id: "p", slug: "mon-article", locale: "fr-BE", title: "Mon article", excerpt: null, status: "PUBLISHED", cover: null, categories: [], tags: [],
      readingMinutes: 1, publishedAt: "2026-05-01T08:00:00.000Z", updatedAt: "2026-05-02T08:00:00.000Z", bodyHtml: "<p>Le <b>texte</b>.</p>", gallery: [], metaTitle: null, metaDescription: null,
    } as const;
    const ld = articleLd({ ...sf, basePath: "/fr" } as Storefront, { ...post, categories: [], tags: [], gallery: [] });
    expect(ld).toMatchObject({ "@type": "Article", headline: "Mon article", description: "Le texte .", url: "https://example.test/fr/blog/mon-article", datePublished: post.publishedAt, dateModified: post.updatedAt, publisher: { "@id": "https://example.test/#organization" } });
    expect(ld).not.toHaveProperty("image");
    expect(ld).not.toHaveProperty("keywords");
    const full = articleLd(sf, { ...post, tags: ["froid", "horeca"], categories: [{ id: "c", name: "Conseils", slug: "conseils" }], gallery: [], cover: { assetId: null, url: "/a.webp", width: 1, height: 1, alt: "" } });
    expect(full).toMatchObject({ image: "https://example.test/a.webp", keywords: "froid, horeca", articleSection: "Conseils" });
  });

  it("strips tags and cuts at a word", () => {
    expect(plainText("<p>Hello&nbsp;<b>world</b> &amp; friends</p>")).toBe("Hello world & friends");
    expect(plainText("one two three four five six", 14)).toBe("one two three…");
    expect(plainText("")).toBeUndefined();
  });

  it("skips the business node without an address and walks category ancestry", () => {
    expect(localBusinessLd(sf)).toBeNull();
    const cats = [
      { id: "1", name: "Froid", slug: "froid", parentId: null, position: 0 },
      { id: "2", name: "Monobloc", slug: "monobloc", parentId: "1", position: 0 },
    ];
    const crumbs = categoryCrumbs(cats, "monobloc");
    expect(crumbs.map((c) => c.path)).toEqual(["/collections/froid", "/collections/monobloc"]);
    const ld = breadcrumbLd(sf, crumbs);
    expect(ld.itemListElement[0]).toEqual({ "@type": "ListItem", position: 1, name: "Accueil", item: "https://example.test/" });
    expect(ld.itemListElement).toHaveLength(3);
  });

  it("adds a Google rating to the business or the organisation, and only when there is one", () => {
    expect(ratingLd(sf, null)).toBeNull();
    expect(ratingLd(sf, { rating: null, count: 0 })).toBeNull();
    expect(ratingLd(sf, { rating: 4.9, count: 87 })).toMatchObject({ "@id": "https://example.test/#organization", aggregateRating: { ratingValue: 4.9, reviewCount: 87, bestRating: 5 } });
    const located = { ...sf, business: { ...sf.business, address: { line1: "Rue Haute 1", line2: null, postalCode: "1000", city: "Bruxelles", country: "BE" } } } as unknown as Storefront;
    expect(ratingLd(located, { rating: 4.9, count: 87 })).toMatchObject({ "@type": "Store", "@id": "https://example.test/#business" });
  });

  it("describes a located business with its type, hours, price range and profiles", () => {
    const profiles = ["https://www.instagram.com/example", "https://www.tiktok.com/@example"];
    const located = {
      ...sf,
      business: {
        ...sf.business,
        type: "BeautySalon",
        priceRange: "€€",
        socialProfiles: profiles,
        address: { line1: "Rue Haute 1", line2: null, postalCode: "1000", city: "Bruxelles", country: "BE" },
        openingHours: [
          { days: ["tu", "we"], opens: "10:00", closes: "18:00" },
          { days: ["sa"], opens: "10:00", closes: "16:00" },
        ],
      },
    } as Storefront;
    const [organization, , business] = siteLd(located) as any[];
    expect(organization.sameAs).toEqual(profiles);
    expect(organization.priceRange).toBeUndefined();
    expect(business).toMatchObject({ "@type": "BeautySalon", priceRange: "€€", sameAs: profiles, address: { "@type": "PostalAddress", addressLocality: "Bruxelles" } });
    expect(business.openingHoursSpecification).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Tuesday", "Wednesday"], opens: "10:00", closes: "18:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Saturday"], opens: "10:00", closes: "16:00" },
    ]);
  });

  it("leaves price range and profiles out when they are not filled in", () => {
    expect(JSON.stringify(siteLd({ ...sf, business: { ...sf.business, address: { line1: "Rue Haute 1", line2: null, postalCode: null, city: null, country: null } } }))).not.toMatch(/sameAs|priceRange/);
  });

  it("offers a mask icon only for an SVG brand mark, in the primary colour", () => {
    const withMark = (url: string) => {
      const theme = structuredClone(Object.values(builtInThemes)[0]!);
      theme.brand = { ...theme.brand, mark: { url, alt: "" }, favicon: null };
      return siteHead({ ...sf, theme }).icons as any;
    };
    expect(withMark("/api/media/o/mark.svg?v=2").other).toEqual([{ rel: "mask-icon", url: "/api/media/o/mark.svg?v=2", color: expect.stringMatching(/^#[0-9a-f]{6}$/) }]);
    expect(withMark("/api/media/o/mark.png")).toEqual({ icon: "/api/media/o/mark.png", apple: "/api/media/o/mark.png", other: undefined });
    expect(siteHead(sf).icons).toBeUndefined();
  });

  it("emits an Offer for one variant and an AggregateOffer for several", () => {
    const base = { id: "p", slug: "p", name: "P", description: "<p>d</p>", brand: "MBM", basePrice: "10.00", compareAtPrice: null, images: [{ url: "/api/media/x.webp", alt: null }], metaTitle: null, metaDescription: null, categories: [{ name: "Cat", slug: "cat" }] };
    const one = productLd(sf, { ...base, variants: [{ id: "v", name: null, sku: "SKU1", available: 0, price: "10.00", priceSource: "base" }] }) as any;
    expect(one.offers["@type"]).toBe("Offer");
    expect(one.offers.availability).toBe("https://schema.org/OutOfStock");
    expect(one.sku).toBe("SKU1");
    expect(one.image).toEqual(["https://example.test/api/media/x.webp"]);
    const many = productLd(sf, {
      ...base,
      variants: [
        { id: "a", name: "A", sku: null, available: null, price: "10.00", priceSource: "base" },
        { id: "b", name: "B", sku: null, available: null, price: "25.50", priceSource: "variant" },
      ],
    }) as any;
    expect(many.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: "10", highPrice: "25.5", offerCount: 2, availability: "https://schema.org/InStock" });
    expect(many.sku).toBeUndefined();
  });
});
