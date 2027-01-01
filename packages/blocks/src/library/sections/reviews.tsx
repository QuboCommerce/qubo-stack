import type { CSSProperties } from "react";
import { defineSection, f, textOf } from "../../core";
import { IconGlyph } from "../icons";
import { mergeReviews, reviewWords, type Review, type ReviewsData } from "../review-list";
import { Empty } from "../shared";
import { columnsField, colsStyle, header, SectionHeader } from "./header";
import { Stars } from "./lists";

const GoogleMark = () => (
  <svg viewBox="0 0 24 24" width="1.1em" height="1.1em" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z" />
  </svg>
);

const sourceNames: Record<Review["source"], string> = { manual: "", google: "Google", salonized: "Salonized", other: "" };

const sourceLabel = (review: Review) => review.sourceLabel || sourceNames[review.source];

/** Where the reviews on show were written, each place once. */
function SourceRow({ reviews, label }: { reviews: Review[]; label: string }) {
  const places = new Map(reviews.flatMap((r) => (sourceLabel(r) ? [[sourceLabel(r), r.source] as const] : [])));
  if (!places.size) return null;
  return (
    <ul className="qb-review-sources" aria-label={label}>
      {[...places].map(([name, source]) => (
        <li key={name}>
          {source === "google" ? (
            <GoogleMark />
          ) : (
            <span className="qb-review-mark" data-source={source} aria-hidden="true">
              {Array.from(name.trim())[0]?.toUpperCase()}
            </span>
          )}
          {name}
        </li>
      ))}
    </ul>
  );
}

function Source({ review }: { review: Review }) {
  const label = sourceLabel(review);
  if (!label) return null;
  return (
    <span className="qb-review-source">
      {review.source === "google" ? <GoogleMark /> : null}
      {label}
    </span>
  );
}

export const Reviews = defineSection({
  name: "Reviews",
  label: "Reviews",
  description: "Customer reviews with stars and where they were written, kept by hand and read live from Google, as a carousel or a grid.",
  category: "sections",
  icon: "star",
  keywords: ["google", "rating", "stars", "testimonials", "social proof"],
  fields: {
    header: header({ title: "What our clients say" }),
    sources: f.group(
      {
        manual: f.toggle({ label: "Reviews from the list below", default: true }),
        google: f.toggle({ label: "Reviews from Google", description: "Needs Google Places in Settings, Integrations. They show on the site, not in the editor." }),
      },
      { label: "Sources", collapsed: false },
    ),
    items: f.list(
      {
        quote: f.text({ label: "Review", multiline: true, default: "Fast, clean, professional work." }),
        author: f.text({ label: "Author", default: "Client name", translatable: false }),
        rating: f.number({ label: "Rating", min: 1, max: 5, step: 1, default: 5 }),
        date: f.text({ label: "Date", description: "As it should read, such as May 2026." }),
        source: f.select(
          [
            { value: "manual", label: "None" },
            { value: "google", label: "Google" },
            { value: "salonized", label: "Salonized" },
            { value: "other", label: "Other" },
          ],
          { label: "Written on", default: "manual" },
        ),
        sourceLabel: f.text({ label: "Name of the source", description: "Replaces the name of the source.", translatable: false }),
      },
      { label: "Reviews", summary: "author", itemLabel: "Review", default: [{}, {}, {}] },
    ),
    layout: f.select(["carousel", "grid"], { label: "Layout", default: "carousel", group: "layout" }),
    columns: columnsField(1, 2, 3),
    autoplay: f.duration({ label: "Move on by itself every (0 is off)", description: "Carousel only. Waits while a visitor points at or tabs through the reviews.", default: 0, max: 30000, group: "layout" }),
    dots: f.toggle({ label: "Dots between the arrows", description: "Carousel only. One per position, and a tap goes there.", group: "layout" }),
    shuffle: f.toggle({ label: "New order on every visit", group: "advanced" }),
    minRating: f.number({ label: "Lowest rating shown", min: 1, max: 5, step: 1, default: 1, group: "advanced" }),
    max: f.number({ label: "Most reviews shown", min: 3, max: 30, step: 1, default: 12, group: "advanced" }),
    structuredData: f.toggle({
      label: "Rating in search results data",
      description: "Adds the Google rating to the page for search engines. Only turn this on for first-party reviews, collected by the business itself: search engines may penalise ratings taken from another review site.",
      default: false,
      group: "advanced",
    }),
    showSource: f.toggle({ label: "Show where it was written", description: "Google asks for its name beside its reviews.", default: true, group: "style" }),
    showSources: f.toggle({ label: "Name the sources under the reviews", description: "One line with every place the reviews come from.", group: "style" }),
    clamp: f.number({ label: "Lines per review (0 shows everything)", description: "Keeps cards the same height. A longer review ends in three dots.", min: 0, max: 12, step: 1, default: 0, group: "style" }),
    look: f.select(["card", "plain"], { label: "Look", default: "card", group: "style" }),
  },
  render: ({ header: h, sources, items, layout, columns, autoplay, shuffle, minRating, max, structuredData, showSource, showSources, dots, clamp, look }, ctx) => {
    const data = ctx.metadata.data?.[ctx.id] as ReviewsData | undefined;
    const reviews = mergeReviews(sources.manual ? items : [], (sources.google && data?.google) || [], {
      minRating,
      max,
      // The order stays put while the list is being edited.
      shuffle: shuffle && !ctx.isEditing,
      seed: data?.seed ?? 0,
    });
    if (!reviews.length) return <Empty label={sources.google ? "Google reviews show here on the site" : "Add a review or turn on a source"} ctx={ctx} />;
    const t = reviewWords(ctx.metadata);
    const carousel = layout === "carousel";
    const cards = reviews.map((review, i) => (
      <figure key={i} className="qb-quote qb-testimonial qb-review" data-look={look}>
        <figcaption className="qb-quote-author">
          <span className="qb-avatar" aria-hidden="true">
            {Array.from(textOf(review.author).trim())[0]?.toUpperCase()}
          </span>
          <span className="qb-review-by">
            <strong>{review.author}</strong>
            {review.date ? <span className="qb-muted qb-small">{review.date}</span> : null}
          </span>
          {showSource ? <Source review={review} /> : null}
        </figcaption>
        <Stars rating={review.rating} label={t.stars(review.rating)} />
        <blockquote className="qb-review-text" style={clamp ? ({ "--qb-lines": clamp } as CSSProperties) : undefined} data-clamp={clamp ? true : undefined}>{review.quote}</blockquote>
      </figure>
    ));
    return (
      <>
        <SectionHeader value={h} ctx={ctx} />
        {carousel ? (
          <div className="qb-reviews" data-autoplay={autoplay || undefined} data-live={ctx.isEditing || undefined}>
            <div className="qb-rail" style={colsStyle(columns, "md")} role="group" aria-label={t.list} tabIndex={ctx.isEditing ? undefined : 0}>
              {cards}
            </div>
            <div className="qb-reviews-nav" data-dots={dots || undefined}>
              <button type="button" data-step="-1" aria-label={t.previous}>
                <IconGlyph name="chevron-left" size="1.25em" />
              </button>
              {dots ? (
                <div className="qb-reviews-dots">
                  {reviews.map((_, i) => (
                    <button key={i} type="button" data-go={i} aria-label={t.go(i + 1)} aria-current={i === 0 || undefined} />
                  ))}
                </div>
              ) : null}
              <button type="button" data-step="1" aria-label={t.next}>
                <IconGlyph name="chevron-right" size="1.25em" />
              </button>
            </div>
          </div>
        ) : (
          <div className="qb-grid" style={colsStyle(columns, "md")}>
            {cards}
          </div>
        )}
        {showSources ? <SourceRow reviews={reviews} label={t.sources} /> : null}
        {structuredData && data?.structuredData ? (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data.structuredData).replace(/</g, "\\u003c") }} />
        ) : null}
      </>
    );
  },
});

export const reviewSections = [Reviews];
