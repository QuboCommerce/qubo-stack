import { Fragment, type CSSProperties } from "react";
import { defineSection, f, imgSource, linkTarget, resolveBodyLinks, resolveLink, responsiveStyle, textOf, type BlockContext, type RenderMetadata } from "../../core";
import { blogWords } from "../blog-words";
import { measures } from "../elements";
import { IconGlyph } from "../icons";
import { changeProps, cornersCss, cornersField, cornersFromStep } from "../frame";
import { aspectOptions, cx, gap, typeStep } from "../shared";
import { columnsField, colsStyle, header, SectionHeader } from "./header";
import { GalleryImages } from "./lists";
import { Pagination, type ListPage } from "./more";

type PostImage = { src: string; alt: string; width?: number; height?: number };

export type PostCard = { title: string; href: string; excerpt?: string; date?: string; minutes?: number; category?: string; tags?: string[]; image?: PostImage };

/** Links of the category filter; `all` leads back to the whole list, `anchor` is the id they point at. */
export type PostFilterLinks = { anchor?: string; all: string; items: { name: string; href: string; active?: boolean }[] };

/** `metadata.data[nodeId]` of a post list. `page` is set when it is the main list of the blog page. */
export type PostListData = PostCard[] | { items: PostCard[]; page?: ListPage; filter?: PostFilterLinks };

/** The post on the page, in `metadata.data.article`. Dates come formatted; `html` is sanitised. */
export type ArticleData = {
  title: string;
  excerpt?: string;
  date?: string;
  /** ISO date for the `<time>` element. */
  dateTime?: string;
  minutes?: number;
  category?: string;
  cover?: PostImage;
  html?: string;
  gallery: PostImage[];
};

export const samplePosts = (n: number): PostCard[] =>
  Array.from({ length: n }, (_, i) => ({ title: `Article ${i + 1}`, href: "#", excerpt: "A short excerpt of the article.", date: "", minutes: 3, category: "Category" }));

export const samplePost: ArticleData = {
  title: "The title of the post",
  excerpt: "The excerpt of the post: one or two sentences that make people want to read on.",
  date: "1 January 2026",
  minutes: 4,
  category: "Category",
  html: `<p>This is a sample post. Each post on the site is shown with this layout, with its own text and images.</p>
<h2>A heading in the post</h2>
<p>Paragraphs, <strong>bold text</strong>, lists and quotes follow the fonts and colors of the theme.</p>
<ul><li>First point</li><li>Second point</li></ul>
<blockquote><p>A quote stands apart from the text around it.</p></blockquote>
<h3>A smaller heading</h3>
<p>The post ends with its gallery, a share button and related posts.</p>`,
  gallery: [],
};

const placeholders = (ctx: BlockContext) => ctx.isEditing || Boolean(ctx.metadata.blueprint);

/** The post being shown. Without one, the editor gets a sample and the site gets nothing. */
function article(ctx: BlockContext): { post: ArticleData; sample: boolean } | null {
  const post = ctx.metadata.data?.article as ArticleData | undefined;
  if (post) return { post, sample: false };
  return placeholders(ctx) ? { post: samplePost, sample: true } : null;
}

type MetaPart = { text: string; icon?: string; dateTime?: string };

/** Category, date and reading time on one line, apart by a dot, or by their icon. */
function MetaLine({ parts, icons }: { parts: (MetaPart | false | "" | 0 | undefined)[]; icons: boolean }) {
  const shown = parts.filter((p): p is MetaPart => Boolean(p));
  if (!shown.length) return null;
  const text = (p: MetaPart) => (p.dateTime ? <time dateTime={p.dateTime}>{p.text}</time> : p.text);
  return (
    <p className="qb-muted qb-small" data-icons={icons || undefined}>
      {icons
        ? shown.map((p, i) => (
            <span key={i}>
              {p.icon ? <IconGlyph name={p.icon} size="1em" /> : null}
              {text(p)}
            </span>
          ))
        : shown.map((p, i) => (
            <Fragment key={i}>
              {i ? " · " : null}
              {text(p)}
            </Fragment>
          ))}
    </p>
  );
}

const textFields = {
  showExcerpt: f.toggle({ label: "Show excerpt", default: true, group: "style" }),
  showCategory: f.toggle({ label: "Show category", group: "style" }),
  showDate: f.toggle({ label: "Show date", default: true, group: "style" }),
  showReadingTime: f.toggle({ label: "Show reading time", group: "style" }),
  showIcons: f.toggle({ label: "Icons beside the date and reading time", group: "style" }),
};
const cardFields = {
  showCover: f.toggle({ label: "Show cover", default: true, group: "style" }),
  ...textFields,
  meta: f.select(
    [
      { value: "joined", label: "On one line with the date" },
      { value: "split", label: "In a label of its own" },
    ],
    { label: "Category", default: "joined", group: "style" },
  ),
};
type CardOptions = Record<Exclude<keyof typeof cardFields, "meta">, boolean> & { meta: string };

function PostCardView({ post, badge, options, ctx, level: Tag, wide, size = "1", sizes = "(min-width: 768px) 33vw, 100vw" }: {
  post: PostCard;
  badge?: string;
  options: CardOptions;
  ctx: BlockContext;
  level: "h2" | "h3";
  /** Cover beside the text: without a cover the text takes the row. In a grid an empty cover keeps the cards aligned. */
  wide?: boolean;
  size?: string;
  sizes?: string;
}) {
  const category = options.showCategory && post.category;
  const split = options.meta === "split";
  const cover = options.showCover && (Boolean(post.image) || !wide || placeholders(ctx));
  return (
    <article className="qb-card" data-look="plain" data-linked data-no-cover={!cover || undefined}>
      {!cover ? null : post.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="qb-card-media qb-post-cover" {...imgSource(post.image.src, sizes, post.image.width)} alt={post.image.alt} loading="lazy" />
      ) : (
        <span className="qb-media-placeholder" aria-hidden="true" />
      )}
      <div className="qb-card-body" style={{ padding: `${gap("sm")} 0` }}>
        {badge || (split && category) ? (
          <p className="qb-post-labels">
            {badge ? (
              <span className="qb-badge qb-font-accent" data-tone="primary">
                {badge}
              </span>
            ) : null}
            {split && category ? (
              <span className="qb-badge qb-font-accent" data-tone="neutral">
                {category}
              </span>
            ) : null}
          </p>
        ) : null}
        <MetaLine
          icons={options.showIcons}
          parts={[
            !split && category && { text: category },
            options.showDate && post.date && { text: post.date, icon: "calendar" },
            options.showReadingTime && post.minutes && { text: blogWords(ctx.metadata).minutes(post.minutes), icon: "clock" },
          ]}
        />
        <Tag className="qb-heading qb-font-heading" style={typeStep(size)}>
          {post.title}
        </Tag>
        {options.showExcerpt && post.excerpt ? <p className="qb-muted">{post.excerpt}</p> : null}
      </div>
      {!ctx.isEditing ? <a className="qb-card-link" href={post.href} aria-label={post.title} /> : null}
    </article>
  );
}

const aspect = { "--qb-media-aspect": "16/9" } as CSSProperties;

/** Plain links, so the filter works before and without the site's script. */
function PostFilter({ links, ctx }: { links: PostFilterLinks; ctx: BlockContext }) {
  const t = blogWords(ctx.metadata);
  const item = (name: string, href: string, active: boolean) => (
    <li key={name}>
      <a href={ctx.isEditing ? undefined : href} aria-current={active || undefined}>
        {name}
      </a>
    </li>
  );
  return (
    <nav id={links.anchor} className="qb-post-filter" aria-label={t.categories}>
      <ul>
        {item(t.all, links.all, !links.items.some((i) => i.active))}
        {links.items.map((i) => item(i.name, i.href, Boolean(i.active)))}
      </ul>
    </nav>
  );
}

const sampleFilter: PostFilterLinks = { all: "#", items: ["Category 1", "Category 2"].map((name) => ({ name, href: "#" })) };

export const PostList = defineSection({
  name: "PostList",
  label: "Blog posts",
  description: "Posts from the blog, newest first, as a grid, a list or with the newest one large. On the blog page it splits into pages.",
  category: "blog",
  icon: "newspaper",
  requires: ["blog"],
  keywords: ["blog", "articles", "news"],
  fields: {
    header: header({ title: "From the blog", align: "start" }),
    category: f.text({ label: "Only posts in category (slug)", translatable: false, inline: false }),
    tag: f.text({ label: "Only posts tagged", translatable: false }),
    limit: f.number({ label: "Number of posts (per page on the blog page)", min: 1, max: 12, step: 1, default: 3 }),
    layout: f.select(
      [
        { value: "grid", label: "Grid" },
        { value: "list", label: "List" },
        { value: "featured-first", label: "Newest one large" },
      ],
      { label: "Layout", default: "grid", group: "layout" },
    ),
    filter: f.select(
      [
        { value: "none", label: "None" },
        { value: "categories", label: "Category buttons" },
      ],
      { label: "Filter above the posts", default: "none", description: "One button per category that has posts. They open the blog page with only that category. Not shown when this list is limited to a category or tag." },
    ),
    featured: f.group(
      {
        badge: f.select(
          [
            { value: "none", label: "No post" },
            { value: "newest", label: "The newest post" },
            { value: "tag", label: "Posts with a tag" },
          ],
          { label: "Put a badge on", default: "none", description: "With \"Newest one large\", a post with the tag takes the large place." },
        ),
        tag: f.text({ label: "Tag", translatable: false, inline: false }),
        label: f.text({ label: "Text on the badge", description: "Empty says \"Featured\" in the language of the page.", inline: false, maxLength: 40 }),
      },
      { label: "Featured badge", collapsed: true },
    ),
    columns: columnsField(1, 2, 3),
    ...cardFields,
  },
  render: ({ header: h, category, tag, limit, layout, filter, featured: mark, columns, ...options }, ctx) => {
    const raw = ctx.metadata.data?.[ctx.id] as PostListData | undefined;
    const data = Array.isArray(raw) ? { items: raw, page: undefined } : raw;
    const posts = (data?.items ?? (placeholders(ctx) ? samplePosts(limit) : [])).slice(0, limit);
    const level = h.title ? "h3" : "h2";
    const links = data?.filter ?? (filter === "categories" && !category && !tag && placeholders(ctx) ? sampleFilter : undefined);
    // Page 2 and a chosen category start with an ordinary post.
    const opening = (data?.page?.number ?? 1) === 1 && !links?.items.some((i) => i.active);
    const wanted = textOf(mark.tag).trim().toLowerCase();
    const tagged = (p: PostCard) => mark.badge === "tag" && wanted !== "" && Boolean(p.tags?.some((t) => t.toLowerCase() === wanted));
    const badgeOf = (p: PostCard) => (tagged(p) || (mark.badge === "newest" && opening && p === posts[0]) ? textOf(mark.label) || blogWords(ctx.metadata).featured : undefined);
    const featured = layout === "featured-first" && opening ? (posts.find(tagged) ?? posts[0]) : undefined;
    const rest = posts.filter((p) => p !== featured);
    const cards = rest.map((p, i) => <PostCardView key={i} post={p} badge={badgeOf(p)} options={options} ctx={ctx} level={level} wide={layout === "list"} />);
    return (
      <>
        <SectionHeader value={h} ctx={ctx} />
        {links ? <PostFilter links={links} ctx={ctx} /> : null}
        {data?.page && !posts.length ? <p className="qb-muted">{blogWords(ctx.metadata).noPosts}</p> : null}
        {featured ? (
          <div className="qb-posts qb-posts-featured" style={aspect}>
            <PostCardView post={featured} badge={badgeOf(featured)} options={options} ctx={ctx} level={level} wide size="3" sizes="(min-width: 768px) 60vw, 100vw" />
          </div>
        ) : null}
        {layout === "list" ? (
          <div className="qb-posts" style={aspect}>
            {cards}
          </div>
        ) : featured && !rest.length ? null : (
          <div className="qb-grid" style={{ ...colsStyle(columns, "lg"), ...aspect }}>
            {cards}
          </div>
        )}
        {data?.page ? <Pagination page={data.page} ctx={ctx} /> : null}
      </>
    );
  },
});

export const RelatedPosts = defineSection({
  name: "RelatedPosts",
  label: "Related posts",
  description: "Other posts to read next: the same category first, then the newest. Hidden when there are none.",
  category: "blog",
  icon: "layers",
  requires: ["blog"],
  keywords: ["blog", "articles", "read next", "similar"],
  fields: {
    header: header({ title: "Keep reading", align: "start" }),
    limit: f.number({ label: "Number of posts", min: 1, max: 12, step: 1, default: 3 }),
    columns: columnsField(1, 2, 3),
    ...cardFields,
  },
  render: ({ header: h, limit, columns, ...options }, ctx) => {
    const data = ctx.metadata.data?.[ctx.id] as PostCard[] | undefined;
    const posts = (data ?? (placeholders(ctx) ? samplePosts(limit) : [])).slice(0, limit);
    if (!posts.length) return null;
    return (
      <>
        <SectionHeader value={h} ctx={ctx} />
        <div className="qb-grid" style={{ ...colsStyle(columns, "lg"), ...aspect }}>
          {posts.map((p, i) => (
            <PostCardView key={i} post={p} options={options} ctx={ctx} level={h.title ? "h3" : "h2"} />
          ))}
        </div>
      </>
    );
  },
});

export const ArticleHeader = defineSection({
  name: "ArticleHeader",
  label: "Post header",
  description: "Title of the blog post with its category, date, reading time, excerpt and cover. For the post template.",
  category: "blog",
  icon: "heading-1",
  requires: ["blog"],
  keywords: ["blog", "article", "title", "cover"],
  fields: {
    layout: f.select(
      [
        { value: "stacked", label: "Cover below the title" },
        { value: "overlay", label: "Title on the cover" },
        { value: "split", label: "Side by side" },
      ],
      { label: "Layout", default: "stacked", group: "layout" },
    ),
    align: f.select(["start", "center"], { label: "Alignment", default: "start", group: "layout" }),
    coverAspect: f.select(aspectOptions.filter((o) => o.value !== "auto"), { label: "Cover ratio", default: "16/9", group: "style" }),
    titleSize: f.select(["3", "4", "5", "6"], { label: "Title size", default: "5", group: "style" }),
    backLink: f.group(
      {
        label: f.text({ label: "Text", description: "Empty leaves the link out." }),
        link: f.link({ label: "Link", default: { kind: "page", value: "blog" } }),
      },
      { label: "Link above the title", collapsed: true },
    ),
    media: f.select(
      [
        { value: "cover", label: "Cover and title" },
        { value: "none", label: "Title only" },
        { value: "cover-only", label: "Cover only" },
      ],
      { label: "Show", default: "cover", group: "style", description: "Cover only is for covers that carry the title themselves; the title stays there for screen readers and search engines. A post without a cover shows its title." },
    ),
    ...textFields,
    showCategory: f.toggle({ label: "Show category", default: true, group: "style" }),
    showReadingTime: f.toggle({ label: "Show reading time", default: true, group: "style" }),
  },
  chrome: { width: { base: "content" }, spacingBottom: { base: "md" } },
  version: 2,
  migrate: { 2: ({ showCover, ...props }) => ({ ...props, ...(showCover === false ? { media: "none" } : {}) }) },
  render: ({ layout, align, coverAspect, titleSize, backLink, media, showExcerpt, showCategory, showDate, showReadingTime, showIcons }, ctx) => {
    const view = article(ctx);
    if (!view) return null;
    const { post, sample } = view;
    const cover = media === "none" ? null : post.cover ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="qb-article-cover"
        {...imgSource(post.cover.src, layout === "split" ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 1200px) 72rem, 100vw", post.cover.width)}
        alt={post.cover.alt}
        fetchPriority="high"
      />
    ) : sample ? (
      <span className="qb-media-placeholder qb-article-cover" aria-hidden="true" />
    ) : null;
    const back = textOf(backLink.label) ? (
      <a className="qb-back-link" href={ctx.isEditing ? undefined : resolveLink(backLink.link, ctx.metadata)} {...linkTarget(backLink.link)}>
        <IconGlyph name="arrow-left" size="1em" />
        <span>{backLink.label}</span>
      </a>
    ) : null;
    if (cover && media === "cover-only")
      return (
        <header className="qb-article-header" data-layout="stacked" data-align={align} style={{ "--qb-media-aspect": coverAspect } as CSSProperties}>
          {back}
          <h1 className="qb-sr-only">{post.title}</h1>
          {cover}
        </header>
      );
    return (
      <header className="qb-article-header" data-layout={cover ? layout : "stacked"} data-align={align} style={{ "--qb-media-aspect": coverAspect } as CSSProperties}>
        {layout === "overlay" ? cover : null}
        <div className="qb-article-header-text">
          {back}
          {showCategory && post.category ? <p className="qb-eyebrow qb-font-accent">{post.category}</p> : null}
          <h1 className="qb-heading qb-font-heading" style={typeStep(titleSize)}>
            {post.title}
          </h1>
          {showExcerpt && post.excerpt ? <p className="qb-muted qb-intro">{post.excerpt}</p> : null}
          <MetaLine
            icons={showIcons}
            parts={[
              showDate && post.date && { text: post.date, dateTime: post.dateTime, icon: "calendar" },
              showReadingTime && post.minutes && { text: blogWords(ctx.metadata).minutes(post.minutes), icon: "clock" },
            ]}
          />
        </div>
        {layout === "overlay" ? null : cover}
      </header>
    );
  },
});

export const ArticleBody = defineSection({
  name: "ArticleBody",
  label: "Post text",
  description: "The text of the blog post in the theme's text styles. For the post template.",
  category: "blog",
  icon: "file-text",
  requires: ["blog"],
  keywords: ["blog", "article", "content", "body"],
  fields: {
    measure: f.select(["prose", "wide", "full"], { label: "Line length", default: "prose", group: "layout" }),
  },
  chrome: { spacingTop: { base: "md" }, spacingBottom: { base: "md" } },
  render: ({ measure }, ctx) => {
    const html = article(ctx)?.post.html;
    if (!html) return null;
    return <div className="qb-prose qb-article-body" style={{ maxWidth: measures[measure] }} dangerouslySetInnerHTML={{ __html: resolveBodyLinks(html, ctx.metadata) }} />;
  },
});

export const ArticleGallery = defineSection({
  name: "ArticleGallery",
  label: "Post gallery",
  description: "The images added to the blog post, as a grid. Hidden when the post has none. For the post template.",
  category: "blog",
  icon: "images",
  requires: ["blog"],
  keywords: ["blog", "article", "photos", "lightbox"],
  version: 3,
  migrate: { 3: changeProps({ radius: cornersFromStep }) },
  fields: {
    header: header({ title: "", align: "start" }),
    columns: columnsField(2, 3, 3),
    aspect: f.select(aspectOptions, { label: "Image ratio", default: "4/3", group: "style" }),
    radius: cornersField("md"),
    lightbox: f.toggle({ label: "Open images in a lightbox", default: true, group: "advanced" }),
  },
  chrome: { spacingTop: { base: "md" }, spacingBottom: { base: "md" } },
  render: ({ header: h, columns, aspect: ratio, radius, lightbox }, ctx) => {
    const view = article(ctx);
    const corners = responsiveStyle({ "media-radius": cornersCss(radius) });
    const style = { ...colsStyle(columns, "xs"), "--qb-media-aspect": ratio, ...corners.style } as CSSProperties;
    if (view?.sample)
      return (
        <>
          <SectionHeader value={h} ctx={ctx} />
          <ul className={cx("qb-grid qb-gallery", corners.className)} style={style}>
            {[0, 1, 2].map((i) => (
              <li key={i}>
                <span className="qb-media-placeholder" aria-hidden="true" />
              </li>
            ))}
          </ul>
        </>
      );
    if (!view?.post.gallery.length) return null;
    return (
      <>
        <SectionHeader value={h} ctx={ctx} />
        <GalleryImages items={view.post.gallery.map((media) => ({ media }))} layout="grid" className={corners.className} style={style} lightbox={lightbox} ctx={ctx} />
      </>
    );
  },
});

export const blogSections = [PostList, ArticleHeader, ArticleBody, ArticleGallery, RelatedPosts];
