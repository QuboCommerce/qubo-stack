import { fontRoles } from "@qubo/stylekit";
import { imgSource } from "../core";
import type { CSSProperties, ReactNode } from "react";
import { Decorated, defineBlock, f, linesAttribute, linkTarget, mapResponsive, nodeRoot, resolveLink, resolveMedia, responsiveStyle, slotRoot, toResponsive, withRichtextLinks, type BlockContext, type NodeRoot, type Responsive, textOf, type ConsentChoice } from "../core";
import { documentWords } from "./document-words";
import { entranceFields, entranceStyle } from "./entrance";
import { IconGlyph, iconNames } from "./icons";
import { frameFields, frameStyle, toFrame, type FrameValues } from "./frame";
import { breaksHelp, stepLeading, typeFields, typeStyle } from "./type";
import { alignOptions, aspectOptions, cx, Empty, gap, radiusOptions, Richtext, textAlign, typeSize, anchorFlex, textAlignOf } from "./shared";
import { VideoControls, VideoLoader, videoSources } from "./video-player";
import { consentGate } from "./consent";

const align = () => f.select(alignOptions, { label: "Alignment", default: "inherit", group: "layout" });

export const Eyebrow = defineBlock({
  name: "Eyebrow",
  label: "Eyebrow",
  description: "Short kicker text above a heading, optionally as a pill with an icon.",
  category: "elements",
  icon: "tag",
  fields: {
    text: f.text({ label: "Text", default: "New season", maxLength: 80 }),
    breaks: f.breaks("text", { description: breaksHelp }),
    icon: f.icon({ label: "Icon" }),
    look: f.select(["text", "pill"], { label: "Look", default: "text", group: "style" }),
    ...typeFields,
    align: align(),
  },
  version: 2,
  migrate: { 2: toResponsive("tracking") },
  render: ({ text, breaks, icon, look, align: a, ...type }, ctx) => {
    const { className, style, attributes } = typeStyle(type);
    const lines = linesAttribute(textOf(text), breaks);
    const content = <Decorated text={text} breaks={breaks} metadata={ctx.metadata} />;
    return (
      <p {...nodeRoot(ctx)} className={cx("qb-eyebrow qb-font-accent", className)} data-look={look} {...attributes} {...lines} style={{ textAlign: textAlign(a), ...style }}>
        <span>
          {icon ? <IconGlyph name={icon} size="1em" /> : null}
          {lines["data-lines"] ? <span>{content}</span> : content}
        </span>
      </p>
    );
  },
});

const bodySizes = [
  { value: "-2", label: "Extra small" },
  { value: "-1", label: "Small" },
  { value: "0", label: "Body" },
  { value: "1", label: "Lead" },
  { value: "2", label: "Large" },
];

const levelDefaults: Record<string, number> = { h1: 5, h2: 4, h3: 3, h4: 2, p: 1 };

export const Heading = defineBlock({
  name: "Heading",
  label: "Heading",
  description: "A title. Level sets semantics (SEO); size and font come from the theme scale.",
  category: "elements",
  icon: "heading",
  fields: {
    text: f.text({ label: "Text", default: "A clear, confident headline", multiline: true }),
    decor: f.decor("text", {
      label: "Highlight",
      description: "Marks words of the heading with a theme highlight (colour, squiggle, brush, circle...). Pick the words per language.",
    }),
    breaks: f.breaks("text", { description: breaksHelp }),
    level: f.select(["h1", "h2", "h3", "h4", "p"], { label: "Level", default: "h2", group: "style" }),
    size: f.responsive(f.select(["auto", ...bodySizes.slice(0, 3), "1", "2", "3", "4", "5", "6", "7"], { label: "Size", default: "auto", group: "style" })),
    font: f.select(["heading", "display", "accent", "body"], { label: "Font", default: "heading", group: "style" }),
    ...typeFields,
    align: f.responsive(align()),
    wrap: f.select(
      [
        { value: "balance", label: "Even lines" },
        { value: "pretty", label: "No short last line" },
        { value: "wrap", label: "Fill each line" },
      ],
      { label: "Line wrapping", default: "balance", group: "advanced" },
    ),
    hyphens: f.select(["auto", "none"], { label: "Hyphens", default: "auto", group: "advanced", description: "Auto splits a long word at the end of a line where its language allows it." }),
  },
  version: 4,
  migrate: {
    // v1 painted the first match of `highlight` in the accent colour.
    2: ({ highlight, ...props }) => ({
      ...props,
      decor: { preset: typeof highlight === "string" && highlight.trim() ? "accent" : "", match: typeof highlight === "string" ? highlight : "", ranges: [] },
    }),
    3: toResponsive("size", "align"),
    4: ({ balance, ...props }) => ({ ...toResponsive("tracking")(props), wrap: balance === false ? "wrap" : "balance" }),
  },
  render: ({ text, decor, breaks, level, size, font, align: a, wrap, hyphens, ...type }, ctx) => {
    const own = typeStyle(type);
    const lines = linesAttribute(textOf(text), breaks);
    const Tag = level as "h1";
    const steps = mapResponsive(size, (s) => (s === "auto" ? levelDefaults[level]! : s));
    const responsive = responsiveStyle({
      size: mapResponsive(steps, typeSize),
      ...stepLeading(steps, ctx.metadata.theme),
      text: mapResponsive(a, textAlign),
    });
    return (
      <Tag
        {...nodeRoot(ctx)}
        className={cx("qb-heading", `qb-font-${font}`, responsive.className, own.className)}
        {...own.attributes}
        {...lines}
        // Composed lines switch the class's balancing off per breakpoint, which an inline value would block.
        style={{ ...responsive.style, ...own.style, textWrap: wrap === "balance" && lines["data-lines"] ? undefined : wrap, hyphens: hyphens === "none" ? "none" : undefined }}
      >
        <Decorated text={text} decor={decor} breaks={breaks} metadata={ctx.metadata} />
      </Tag>
    );
  },
});

export const measures = { prose: undefined, wide: "90ch", full: "none" };

export const Text = defineBlock({
  name: "Text",
  label: "Text",
  description: "Rich text paragraph(s) with links, lists and emphasis.",
  category: "elements",
  icon: "text",
  fields: {
    body: f.richtext({ label: "Text", default: "<p>Tell your story in a sentence or two. Keep it short and specific.</p>" }),
    size: f.responsive(
      f.select(bodySizes, { label: "Size", default: "0", group: "style" }),
    ),
    ...typeFields,
    align: f.responsive(align()),
    wrap: f.select(
      [
        { value: "pretty", label: "No short last line" },
        { value: "wrap", label: "Fill each line" },
      ],
      { label: "Line wrapping", default: "pretty", group: "advanced" },
    ),
    measure: f.select(["prose", "wide", "full"], { label: "Line length", default: "prose", group: "layout" }),
    numbered: f.toggle({ label: "Number the headings", description: "For legal documents: heading 2 becomes \"Article 1\", heading 3 \"1.1\".", group: "style" }),
  },
  version: 3,
  migrate: { 2: toResponsive("size", "align"), 3: toResponsive("tracking") },
  render: ({ body, size, align: a, wrap, measure, numbered, ...type }, ctx) => {
    const own = typeStyle(type);
    const responsive = responsiveStyle({
      size: mapResponsive(size, typeSize),
      ...stepLeading(size, ctx.metadata.theme),
      text: mapResponsive(a, textAlign),
      ...(measure !== "full" ? { mx: mapResponsive(a, (v) => (v === "center" ? "auto" : undefined)) } : {}),
    });
    const word = numbered ? ({ "--qb-article": JSON.stringify(documentWords(ctx.metadata).article) } as CSSProperties) : undefined;
    return (
      <Richtext
        root={{ ...nodeRoot(ctx), ...own.attributes }}
        value={ctx.isEditing ? body : withRichtextLinks(body, ctx.metadata)}
        className={cx(own.className, numbered && "qb-numbered", responsive.className)}
        style={{ ...responsive.style, ...own.style, ...word, maxWidth: measures[measure], textWrap: wrap === "wrap" ? "wrap" : undefined }}
      />
    );
  },
});

export const Button = defineBlock({
  name: "Button",
  label: "Button",
  description: "Call-to-action link styled by the theme's button styles and the section's color scheme.",
  category: "elements",
  icon: "mouse-pointer-click",
  fields: {
    label: f.text({ label: "Label", default: "Get started", maxLength: 60 }),
    link: f.link({ label: "Link", default: { kind: "page", value: "contact" } }),
    emphasis: f.emphasis({ label: "Emphasis", default: "primary" }),
    buttonStyle: f.buttonStyle({ label: "Button style" }),
    icon: f.icon({ label: "Icon" }),
    iconPosition: f.select(["end", "start"], { label: "Icon position", default: "end", group: "style" }),
    trail: f.select(["none", "arrow"], { label: "After the label", default: "none", group: "style", description: "An arrow that belongs to the text: it stays on the line of the last word and shares its underline." }),
    iconOnly: f.toggle({ label: "Icon only", group: "style", description: "Shows the icon alone. The label stays its name for screen readers." }),
    size: f.select(
      [
        { value: "sm", label: "S" },
        { value: "md", label: "M" },
        { value: "lg", label: "L" },
        { value: "xl", label: "XL (48 px)" },
        { value: "2xl", label: "2XL (56 px)" },
      ],
      { label: "Size", default: "md", group: "style" },
    ),
    font: f.select([{ value: "inherit", label: "Button style" }, ...fontRoles], { label: "Label font", default: "inherit", group: "style" }),
    fullWidth: f.toggle({ label: "Full width", group: "layout" }),
  },
  render: ({ label, link, emphasis, buttonStyle, icon, iconPosition, trail, iconOnly, size, font, fullWidth }, ctx) => {
    const href = resolveLink(link, ctx.metadata);
    const glyph = icon ? <IconGlyph name={icon} size="1.1em" /> : null;
    const alone = iconOnly && Boolean(glyph);
    const style = {
      ...(font === "inherit" ? {} : { "--qb-btn-font": `var(--qb-font-${font})`, fontStyle: `var(--qb-font-${font}-style, normal)` }),
      ...(fullWidth ? { width: "100%" } : {}),
    } as CSSProperties;
    return (
      <a
        {...nodeRoot(ctx)}
        className="qb-button"
        href={ctx.isEditing ? undefined : href}
        data-emphasis={emphasis}
        data-button-style={buttonStyle || undefined}
        data-size={size}
        data-icon-only={alone || undefined}
        style={Object.keys(style).length ? style : undefined}
        {...linkTarget(link)}
      >
        {iconPosition === "start" ? glyph : null}
        <span className={alone ? "qb-sr-only" : undefined}>
          {label}
          {trail === "arrow" && !alone ? <span className="qb-button-trail" aria-hidden="true">{"\u00a0\u2192"}</span> : null}
        </span>
        {iconPosition === "end" ? glyph : null}
      </a>
    );
  },
});

export const ButtonGroup = defineBlock({
  name: "ButtonGroup",
  label: "Button group",
  description: "A row of buttons that wraps on small screens.",
  category: "elements",
  icon: "rectangle-ellipsis",
  fields: {
    buttons: f.slot({
      label: "Buttons",
      allow: ["Button"],
      default: [
        { type: "Button", props: { label: "Get started", emphasis: "primary" } },
        { type: "Button", props: { label: "Learn more", emphasis: "outline", link: { kind: "anchor", value: "details" } } },
      ],
    }),
    align: f.responsive(f.select(["start", "center", "end"], { label: "Alignment", default: "start", group: "layout" })),
    gap: f.step("space", { label: "Gap", default: "xs", max: "lg" }),
    stackOnMobile: f.toggle({ label: "Stack on mobile", group: "layout" }),
  },
  version: 2,
  migrate: { 2: toResponsive("align") },
  render: ({ buttons: Buttons, align: a, gap: g, stackOnMobile }, ctx) => {
    const { className, style } = responsiveStyle({ justify: mapResponsive(a, (v) => (v === "start" ? "flex-start" : v === "end" ? "flex-end" : "center")) });
    return <Buttons {...slotRoot(ctx)} className={cx("qb-button-group", stackOnMobile && "qb-stack-mobile", className)} style={{ ...style, gap: gap(g) }} />;
  },
});

export const mediaMasks = ["none", "circle", "arch", "squircle", "blob", "slant", "custom"] as const;
export type MediaMask = (typeof mediaMasks)[number];

/** Shape, scroll reveal and parallax: shared by Image and Video, all CSS. */
const ambientField = () =>
  f.select(
    [
      { value: "none", label: "None" },
      { value: "pulse", label: "Pulse" },
      { value: "float", label: "Float" },
    ],
    { label: "Ambient movement", default: "none", group: "style", description: "Keeps going slowly while the page is open. Stands still in the Studio and for visitors who ask for less motion." },
  );

/** Value of `data-ambient`; nothing where the element should stand still. */
const ambientOf = (ambient: string, ctx: BlockContext) => (ambient === "none" || ctx.isEditing || ctx.metadata.theme?.motion.profile === "none" ? undefined : ambient);

const mediaFx = {
  mask: f.select(
    [
      { value: "none", label: "None" },
      { value: "circle", label: "Circle" },
      { value: "arch", label: "Arch" },
      { value: "squircle", label: "Soft square" },
      { value: "blob", label: "Blob" },
      { value: "slant", label: "Slanted edge" },
      { value: "custom", label: "Custom shape" },
    ],
    { label: "Shape", default: "none", group: "style" },
  ),
  maskImage: f.media({ label: "Custom shape (SVG or PNG, transparent parts are hidden)", group: "style", translatableAlt: false }),
  reveal: f.select(
    [
      { value: "none", label: "None" },
      { value: "fade", label: "Fade" },
      { value: "rise", label: "Rise" },
      { value: "wipe", label: "Wipe up" },
      { value: "grow", label: "Grow" },
    ],
    { label: "Reveal on scroll", default: "none", group: "style" },
  ),
  parallax: f.select(["none", "subtle", "strong"], { label: "Parallax", default: "none", group: "style" }),
};

type MediaFxValues = { mask: MediaMask; maskImage: Parameters<typeof resolveMedia>[0]; reveal: string; parallax: string };

/** Square shapes default to a square ratio when the ratio is left on Original. */
const frameRatio = (aspect: string, mask: MediaMask) =>
  aspect !== "auto" ? aspect : mask === "circle" || mask === "squircle" ? "1/1" : undefined;

function MediaFigure({
  ambient,
  fx,
  aspect,
  frame,
  hover,
  caption,
  captionPosition,
  captionStyle,
  annotations,
  ctx,
  root,
  enter,
  children,
}: {
  ambient?: string;
  fx: MediaFxValues;
  aspect: Responsive<string>;
  frame: FrameValues;
  hover?: string;
  caption?: string;
  captionPosition?: string;
  captionStyle?: string;
  annotations?: Annotation[];
  ctx: { metadata: Parameters<typeof resolveMedia>[1] };
  root?: NodeRoot;
  enter?: ReturnType<typeof entranceStyle>;
  children: ReactNode;
}) {
  const pins = (annotations ?? []).filter((a) => a.label);
  const onFrame = pins.length ? (
    <ol className="qb-annotations" aria-hidden="true">
      {pins.map((a, i) => (
        <li
          key={i}
          data-side={a.side === "auto" ? (a.x > 60 ? "left" : "right") : a.side}
          style={{ "--qb-pin-x": `${a.x}%`, "--qb-pin-y": `${a.y}%` } as CSSProperties}
        >
          <span className="qb-annotation-pin">{i + 1}</span>
          <span className="qb-annotation-label">{a.label}</span>
        </li>
      ))}
    </ol>
  ) : null;
  const legend = pins.length ? (
    <ol className="qb-annotation-legend">
      {pins.map((a, i) => (
        <li key={i}>
          <span className="qb-annotation-pin">{i + 1}</span>
          {a.label}
        </li>
      ))}
    </ol>
  ) : null;
  return (
    <MediaFigureBase
      ambient={ambient}
      fx={fx}
      aspect={aspect}
      frame={frame}
      hover={hover}
      caption={caption}
      captionPosition={captionPosition}
      captionStyle={captionStyle}
      annotated={pins.length > 0}
      onFrame={onFrame}
      after={legend}
      ctx={ctx}
      root={root}
      enter={enter}
    >
      {children}
    </MediaFigureBase>
  );
}

type Annotation = { x: number; y: number; label: string; side: string };

const annotationFields = {
  annotations: f.list(
    {
      label: f.text({ label: "Label", default: "Detail" }),
      x: f.number({ label: "Across (%)", default: 50, min: 0, max: 100, step: 1 }),
      y: f.number({ label: "Down (%)", default: 50, min: 0, max: 100, step: 1 }),
      side: f.select(["auto", "left", "right"], { label: "Label side", default: "auto" }),
    },
    {
      label: "Annotations",
      summary: "label",
      itemLabel: "Pin",
      group: "advanced",
      description: "Numbered pins on the picture. Labels sit beside the pin on wide screens and move into a legend below on narrow ones.",
    },
  ),
};

function MediaFigureBase({
  ambient,
  fx,
  aspect,
  frame,
  hover,
  caption,
  captionPosition,
  captionStyle,
  annotated,
  onFrame,
  after,
  ctx,
  root,
  enter,
  children,
}: {
  ambient?: string;
  fx: MediaFxValues;
  aspect: Responsive<string>;
  frame: FrameValues;
  hover?: string;
  caption?: string;
  captionPosition?: string;
  captionStyle?: string;
  annotated?: boolean;
  /** Drawn over the media, inside the frame (annotation pins). */
  onFrame?: ReactNode;
  /** Below the frame, before a caption (annotation legend). */
  after?: ReactNode;
  ctx: { metadata: Parameters<typeof resolveMedia>[1] };
  root?: NodeRoot;
  enter?: ReturnType<typeof entranceStyle>;
  children: ReactNode;
}) {
  const maskSrc = fx.mask === "custom" ? resolveMedia(fx.maskImage, ctx.metadata)?.src : undefined;
  const ratio = mapResponsive(aspect, (a) => frameRatio(a, fx.mask));
  const responsive = responsiveStyle({ aspect: ratio });
  const look = frameStyle(frame);
  const overlay = caption && captionPosition === "overlay";
  return (
    <figure
      {...root}
      className={cx("qb-figure", enter?.className)}
      style={enter?.style}
      data-annotated={annotated || undefined}
      data-reveal={fx.reveal !== "none" ? fx.reveal : undefined}
      data-hover={hover && hover !== "none" ? hover : undefined}
      data-ambient={ambient}
    >
      <div
        className={cx("qb-media-frame", look.className, responsive.className)}
        data-mask={fx.mask !== "none" && (fx.mask !== "custom" || maskSrc) ? fx.mask : undefined}
        data-parallax={fx.parallax !== "none" ? fx.parallax : undefined}
        data-ratio={Object.values(ratio).some(Boolean) || undefined}
        style={
          {
            ...responsive.style,
            ...look.style,
            ...(maskSrc ? { "--qb-mask-image": `url(${JSON.stringify(maskSrc)})` } : {}),
          } as CSSProperties
        }
      >
        {children}
        {onFrame}
        {overlay ? (
          <figcaption className="qb-figure-overlay" data-style={captionStyle === "plate" ? "plate" : undefined}>
            {caption}
          </figcaption>
        ) : null}
      </div>
      {after}
      {caption && !overlay ? <figcaption className="qb-muted">{caption}</figcaption> : null}
    </figure>
  );
}

export const Image = defineBlock({
  name: "Image",
  label: "Image",
  description: "Picture from the media library with ratio, shape, corner radius, hover, scroll reveal, parallax, caption and optional link.",
  category: "elements",
  icon: "image",
  fields: {
    image: f.media({ label: "Image" }),
    aspect: f.responsive(f.select(aspectOptions, { label: "Aspect ratio", default: "auto", group: "style" })),
    fit: f.select(["cover", "contain"], { label: "Fit", default: "cover", group: "style" }),
    blend: f.select(
      [
        { value: "normal", label: "Normal" },
        { value: "multiply", label: "Blend white away" },
      ],
      { label: "Blend", default: "normal", group: "style", description: "For product photos on a white background shown on a light surface: the white takes the colour of the surface." },
    ),
    ...frameFields(),
    ...mediaFx,
    ...entranceFields,
    ambient: ambientField(),
    hover: f.select(
      [
        { value: "none", label: "None" },
        { value: "zoom", label: "Zoom" },
        { value: "lift", label: "Lift" },
        { value: "color", label: "Grey to colour" },
        { value: "shine", label: "Shine" },
      ],
      { label: "Hover", default: "none", group: "style", description: "Best on linked images: movement on hover reads as clickable." },
    ),
    caption: f.text({ label: "Caption" }),
    captionPosition: f.select(["below", "overlay"], { label: "Caption position", default: "below", group: "style" }),
    captionStyle: f.select(
      [
        { value: "scrim", label: "Shaded strip" },
        { value: "plate", label: "Plate (small label in the corner)" },
      ],
      { label: "Overlay caption style", default: "scrim", group: "style" },
    ),
    link: f.link({ label: "Link", default: { kind: "url", value: "" } }),
    zoom: f.toggle({ label: "Enlarge on tap", group: "style", description: "Opens the picture large over a darkened page; a tap outside closes it. Ignored when the image links somewhere." }),
    ...annotationFields,
    priority: f.toggle({ label: "Load first (above the fold)", group: "advanced" }),
  },
  version: 3,
  migrate: { 2: toResponsive("aspect"), 3: toFrame },
  render: ({ image, aspect, fit, blend, radius, shadow, border, mask, maskImage, reveal, parallax, hover, caption, captionPosition, captionStyle, annotations, link, zoom, priority, ambient, ...own }, ctx) => {
    const enter = entranceStyle(own, ctx);
    const media = resolveMedia(image, ctx.metadata);
    const href = resolveLink(link, ctx.metadata);
    if (!media) return <Empty label="Choose an image" ctx={ctx} minHeight={180} root={nodeRoot(ctx)} />;
    const img = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="qb-image"
        {...imgSource(media.src, "(min-width: 1024px) 60vw, 100vw", media.width)}
        alt={media.alt}
        width={media.width}
        height={media.height}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        data-blend={blend !== "normal" ? blend : undefined}
        data-zoom={zoom && !href ? true : undefined}
        style={{ objectFit: fit, objectPosition: media.objectPosition }}
      />
    );
    return (
      <MediaFigure
        ambient={ambientOf(ambient, ctx)}
        // Both animate the figure, so an entrance replaces the scroll reveal.
        fx={{ mask, maskImage, reveal: enter.style ? "none" : reveal, parallax }}
        aspect={aspect}
        frame={{ radius, shadow, border }}
        hover={hover}
        caption={caption}
        captionPosition={captionPosition}
        captionStyle={captionStyle}
        annotations={annotations}
        ctx={ctx}
        root={nodeRoot(ctx)}
        enter={enter}
      >
        {href && !ctx.isEditing ? (
          <a className="qb-media-link" href={href} {...linkTarget(link)}>
            {img}
          </a>
        ) : (
          img
        )}
      </MediaFigure>
    );
  },
});

export const Video = defineBlock({
  name: "Video",
  label: "Video",
  description:
    "Self-hosted video file with poster: a muted loop like a GIF, or a player with browser, minimal or no controls. Free content can sit on top. Same shapes, reveal and parallax as images.",
  category: "elements",
  icon: "video",
  fields: {
    video: f.media({ label: "Video", accept: "video", translatableAlt: false }),
    videoAlt: f.media({
      label: "Second format (optional)",
      accept: "video",
      translatableAlt: false,
      description: "The same video as WebM next to MP4, or the other way round. Each browser loads only one: WebM when it can.",
    }),
    mobileVideo: f.media({ label: "Mobile video (optional)", accept: "video", translatableAlt: false }),
    mobileVideoAlt: f.media({ label: "Mobile video, second format (optional)", accept: "video", translatableAlt: false }),
    poster: f.media({ label: "Poster image", translatableAlt: false }),
    mode: f.select(
      [
        { value: "ambient", label: "Loop like a GIF" },
        { value: "player", label: "Player with controls" },
      ],
      { label: "Mode", default: "ambient", description: "Both pause off-screen. Loops play muted and show the poster when reduced motion is on." },
    ),
    controls: f.select(
      [
        { value: "native", label: "Browser" },
        { value: "minimal", label: "Minimal" },
        { value: "none", label: "None" },
      ],
      { label: "Controls (player)", default: "native", description: "Minimal: a play button on the picture, mute and a progress line. None: starts on its own, muted." },
    ),
    autoplay: f.toggle({ label: "Start on its own (player)", description: "Starts muted, because browsers block sound until the visitor taps." }),
    loop: f.toggle({ label: "Repeat (player)", description: "Off: the video stops at the end." }),
    overlay: f.slot({ label: "On top of the video" }),
    overlayAnchor: f.anchor({ label: "Position on the video", default: "bottom-left" }),
    aspect: f.responsive(f.select(aspectOptions, { label: "Aspect ratio", default: "16/9", group: "style" })),
    ...frameFields(),
    loading: f.select(
      [
        { value: "none", label: "None" },
        { value: "pulse", label: "Pulse" },
        { value: "icon", label: "Brand mark" },
      ],
      { label: "While loading", default: "none", group: "style", description: "Shown on the frame until the video can play." },
    ),
    ...mediaFx,
    caption: f.text({ label: "Caption" }),
  },
  version: 3,
  migrate: { 2: toResponsive("aspect"), 3: toFrame },
  render: (
    { video, videoAlt, mobileVideo, mobileVideoAlt, poster, mode, controls, autoplay, loop, overlay: Overlay, overlayAnchor, aspect, radius, shadow, border, loading, mask, maskImage, reveal, parallax, caption },
    ctx,
  ) => {
    const sources = videoSources({ wide: [video, videoAlt], phone: [mobileVideo, mobileVideoAlt] }, ctx.metadata);
    const main = sources.filter((s) => !s.media).at(-1);
    if (!main) return <Empty label="Choose a video" ctx={ctx} minHeight={180} root={nodeRoot(ctx)} />;
    const posterMedia = resolveMedia(poster, ctx.metadata);
    const ambient = mode === "ambient";
    // Without controls nobody could start it. Autoplay is always muted.
    const auto = ambient || autoplay || controls === "none";
    return (
      <MediaFigure fx={{ mask, maskImage, reveal, parallax }} aspect={aspect} frame={{ radius, shadow, border }} caption={caption} ctx={ctx} root={nodeRoot(ctx)}>
        <video
          // A playing element ignores new sources, so the editor needs a fresh one.
          key={sources.map((s) => s.src).join()}
          className="qb-video"
          poster={posterMedia?.src}
          autoPlay={auto}
          muted={auto}
          loop={ambient || loop}
          playsInline
          controls={!ambient && controls === "native"}
          disablePictureInPicture={ambient || undefined}
          data-ambient={ambient || undefined}
          data-player={ambient ? undefined : controls}
          data-loading={loading !== "none" ? loading : undefined}
          preload={auto || loading !== "none" ? "auto" : "metadata"}
          style={{ objectPosition: posterMedia?.objectPosition }}
        >
          {sources.map((s, i) => (
            <source key={i} src={s.src} type={s.type} media={s.media} />
          ))}
        </video>
        {loading !== "none" ? <VideoLoader look={loading} meta={ctx.metadata} /> : null}
        {!ambient && controls === "minimal" ? (
          <VideoControls autoplay={auto} src={main.src} muteSide={overlayAnchor === "bottom-right" ? "start" : "end"} meta={ctx.metadata} />
        ) : null}
        <Overlay className="qb-video-overlay" minEmptyHeight={48} style={{ ...anchorFlex(overlayAnchor, "column"), textAlign: textAlignOf(overlayAnchor) }} />
      </MediaFigure>
    );
  },
});

export const Icon = defineBlock({
  name: "Icon",
  label: "Icon",
  description: "A single icon, optionally in a tinted circle.",
  category: "elements",
  icon: "smile",
  fields: {
    icon: f.icon({ label: "Icon", default: "snowflake" }),
    size: f.select(["sm", "md", "lg", "xl"], { label: "Size", default: "md", group: "style" }),
    tone: f.select(["text", "primary", "accent", "muted"], { label: "Color", default: "primary", group: "style" }),
    framed: f.toggle({ label: "Framed", default: true, group: "style" }),
  },
  render: ({ icon, size, tone, framed }, ctx) => (
    <span {...nodeRoot(ctx)} className="qb-icon" data-size={size} data-tone={tone} data-framed={framed || undefined}>
      <IconGlyph name={icon} size="1em" />
    </span>
  ),
});

export const Badge = defineBlock({
  name: "Badge",
  label: "Badge",
  description: "Small label: 'New', 'Best seller', 'Certified'.",
  category: "elements",
  icon: "badge",
  fields: {
    text: f.text({ label: "Text", default: "New", maxLength: 40 }),
    tone: f.select(["primary", "accent", "neutral", "outline"], { label: "Tone", default: "accent", group: "style" }),
  },
  render: ({ text, tone }, ctx) => (
    <span {...nodeRoot(ctx)} className="qb-badge qb-font-accent" data-tone={tone}>
      {text}
    </span>
  ),
});

export const Stat = defineBlock({
  name: "Stat",
  label: "Stat",
  description: "A big number with a label: '15+ years', '2,400 installs'.",
  category: "elements",
  icon: "trending-up",
  fields: {
    value: f.text({ label: "Value", default: "15+", maxLength: 16 }),
    label: f.text({ label: "Label", default: "Years of experience" }),
    align: align(),
  },
  render: ({ value, label, align: a }, ctx) => (
    <div {...nodeRoot(ctx)} className="qb-stat" style={{ textAlign: textAlign(a) }}>
      <div className="qb-stat-value qb-font-display">{value}</div>
      <div className="qb-muted">{label}</div>
    </div>
  ),
});

export const List = defineBlock({
  name: "List",
  label: "List",
  description: "Bullet, numbered, check or icon list.",
  category: "elements",
  icon: "list",
  fields: {
    items: f.list(
      {
        text: f.text({ label: "Text", default: "Benefit" }),
        icon: f.icon({ label: "Icon (icon lists)" }),
      },
      {
        label: "Items",
        summary: "text",
        itemLabel: "Item",
        default: [{ text: "Free on-site assessment", icon: "" }, { text: "Certified technicians", icon: "" }, { text: "24/7 emergency service", icon: "" }],
      },
    ),
    marker: f.select(["check", "bullet", "number", "icon"], { label: "Marker", default: "check", group: "style" }),
    gap: f.step("space", { label: "Gap", default: "2xs", max: "md" }),
  },
  render: ({ items, marker, gap: g }, ctx) => {
    const Tag = marker === "number" ? "ol" : "ul";
    return (
      <Tag {...nodeRoot(ctx)} className="qb-list" data-marker={marker} style={{ gap: gap(g) }}>
        {items.map((item, i) => (
          <li key={i}>
            {marker === "check" || (marker === "icon" && item.icon) ? (
              <IconGlyph className="qb-list-icon" name={marker === "check" ? "check" : item.icon} size="1.1em" />
            ) : null}
            <span>{item.text}</span>
          </li>
        ))}
      </Tag>
    );
  },
});

export const QuoteBlock = defineBlock({
  name: "Quote",
  label: "Quote",
  description: "Customer quote with author, role, avatar and optional star rating.",
  category: "elements",
  icon: "quote",
  fields: {
    quote: f.text({ label: "Quote", multiline: true, default: "They installed our cold room in two days. Zero downtime." }),
    author: f.text({ label: "Author", default: "Jamie L.", translatable: false }),
    role: f.text({ label: "Role / company", default: "Restaurant owner" }),
    avatar: f.media({ label: "Avatar" }),
    rating: f.number({ label: "Rating (0 = hidden)", min: 0, max: 5, step: 1, default: 5 }),
    size: f.select(["md", "lg"], { label: "Size", default: "md", group: "style" }),
  },
  render: ({ quote, author, role, avatar, rating, size }, ctx) => {
    const img = resolveMedia(avatar, ctx.metadata);
    return (
      <figure {...nodeRoot(ctx)} className="qb-quote" data-size={size}>
        {rating > 0 ? (
          <div className="qb-rating" aria-label={`${rating} out of 5`}>
            {Array.from({ length: 5 }, (_, i) => (
              <IconGlyph key={i} name="star" size="1em" fill={i < rating ? "currentColor" : "none"} />
            ))}
          </div>
        ) : null}
        <blockquote className="qb-quote-text">{quote}</blockquote>
        <figcaption className="qb-quote-author">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...imgSource(img.src, "96px", img.width)} alt={img.alt} className="qb-avatar" />
          ) : null}
          <span>
            <strong>{author}</strong>
            {role ? <span className="qb-muted"> · {role}</span> : null}
          </span>
        </figcaption>
      </figure>
    );
  },
});

/** Only these hosts may be embedded; anything else renders nothing. */
export const embedProviders: { name: string; match: RegExp; consent: ConsentChoice; toSrc: (url: URL) => string | null }[] = [
  {
    name: "YouTube",
    match: /(^|\.)youtube\.com$|(^|\.)youtu\.be$/,
    consent: "marketing",
    toSrc: (u) => {
      const id = u.hostname.includes("youtu.be") ? u.pathname.slice(1) : u.searchParams.get("v") ?? u.pathname.split("/").pop();
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    },
  },
  { name: "Vimeo", match: /(^|\.)vimeo\.com$/, consent: "marketing", toSrc: (u) => `https://player.vimeo.com/video/${u.pathname.split("/").filter(Boolean).pop()}` },
  { name: "Google Maps", match: /(^|\.)google\.[a-z.]+$/, consent: "functional", toSrc: (u) => (u.pathname.startsWith("/maps") ? u.toString() : null) },
  { name: "Spotify", match: /(^|\.)spotify\.com$/, consent: "marketing", toSrc: (u) => `https://open.spotify.com/embed${u.pathname.replace(/^\/embed/, "")}` },
  { name: "Calendly", match: /(^|\.)calendly\.com$/, consent: "functional", toSrc: (u) => u.toString() },
  { name: "Typeform", match: /(^|\.)typeform\.com$/, consent: "functional", toSrc: (u) => u.toString() },
  { name: "Salonized", match: /(^|\.)salonized\.com$/, consent: "functional", toSrc: (u) => u.toString() },
];

/** The frame of an allowed address, who serves it and what a visitor agrees to by loading it. */
export function embedOf(raw: string): { src: string; provider: string; consent: ConsentChoice } | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    const provider = embedProviders.find((p) => p.match.test(url.hostname));
    const src = provider?.toSrc(url);
    return provider && src ? { src, provider: provider.name, consent: provider.consent } : null;
  } catch {
    return null;
  }
}

export const embedSrc = (raw: string): string | null => embedOf(raw)?.src ?? null;

export const Embed = defineBlock({
  name: "Embed",
  label: "Embed",
  description: "YouTube, Vimeo, Google Maps, Spotify, Calendly, Typeform or Salonized embed (allow-listed).",
  category: "elements",
  icon: "code",
  fields: {
    url: f.text({ label: "URL", translatable: false, placeholder: "https://www.youtube.com/watch?v=…" }),
    title: f.text({ label: "Accessible title", default: "Embedded content" }),
    aspect: f.select(aspectOptions.filter((o) => o.value !== "auto").map((o) => o), { label: "Aspect ratio", default: "16/9", group: "style" }),
    height: f.responsive(
      f.group({
        v: f.number({ label: "Height", default: 0, min: 0, max: 2000, step: 10 }),
        u: f.select(["px", "vh", "svh"].map((u) => ({ value: u, label: u })), { label: "Unit", default: "px" }),
      }),
      { label: "Height", group: "style", description: "0: the height follows the ratio." },
    ),
    radius: f.select(radiusOptions, { label: "Corners", default: "lg", group: "style" }),
  },
  render: ({ url, title, aspect, height, radius }, ctx) => {
    const embed = embedOf(url);
    if (!embed) return <Empty label={url ? "This provider isn't allowed" : "Paste a video, map or booking URL"} ctx={ctx} minHeight={180} root={nodeRoot(ctx)} />;
    const { className, style: box } = responsiveStyle({
      aspect: mapResponsive(height, (h) => (h.v ? undefined : aspect)),
      height: mapResponsive(height, (h) => (h.v ? `${h.v}${h.u}` : undefined)),
    });
    const style = { ...box, borderRadius: `var(--qb-radius-${radius})` };
    return consentGate(
      ctx,
      { category: embed.consent, root: nodeRoot(ctx), link: { href: url, label: embed.provider }, className, style },
      ({ root, load }) => (
        <iframe
          {...root}
          className={cx("qb-embed", className)}
          {...load(embed.src)}
          title={title}
          loading="lazy"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          style={style}
        />
      ),
    );
  },
});

export const Card = defineBlock({
  name: "Card",
  label: "Card",
  description: "Surface with optional image on top and free content inside; whole card can link.",
  category: "elements",
  icon: "square",
  fields: {
    image: f.media({ label: "Image" }),
    aspect: f.select(aspectOptions.map((o) => o), { label: "Image ratio", default: "4/3", group: "style" }),
    content: f.slot({
      label: "Content",
      default: [
        { type: "Heading", props: { text: "Card title", level: "h3", size: "2" } },
        { type: "Text", props: { body: "<p>A short supporting sentence.</p>", tone: "muted" } },
      ],
    }),
    link: f.link({ label: "Card link", default: { kind: "url", value: "" } }),
    look: f.select(
      [
        { value: "surface", label: "Surface" },
        { value: "outline", label: "Outline" },
        { value: "plain", label: "Plain" },
        { value: "corner", label: "Corner (hairline diagonal, tinted upper triangle)" },
      ],
      { label: "Look", default: "surface", group: "style" },
    ),
    padding: f.step("space", { label: "Padding", default: "md", max: "xl" }),
    hover: f.select(
      [
        { value: "none", label: "None" },
        { value: "lift", label: "Lift" },
        { value: "zoom", label: "Zoom image" },
        { value: "border", label: "Highlight border" },
      ],
      { label: "Hover (linked cards)", default: "lift", group: "style" },
    ),
  },
  render: ({ image, aspect, content: Content, link, look, padding, hover }, ctx) => {
    const img = resolveMedia(image, ctx.metadata);
    const href = resolveLink(link, ctx.metadata);
    return (
      <article {...nodeRoot(ctx)} className="qb-card" data-look={look} data-linked={href ? true : undefined} data-hover={hover !== "none" ? hover : undefined}>
        {img ? (
          <div className="qb-card-figure">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="qb-card-media"
              {...imgSource(img.src, "(min-width: 768px) 33vw, 100vw", img.width)}
              alt={img.alt}
              loading="lazy"
              style={{ aspectRatio: aspect === "auto" ? undefined : aspect, objectPosition: img.objectPosition }}
            />
          </div>
        ) : null}
        <Content className="qb-card-body" style={{ padding: look === "plain" ? `${gap("sm")} 0` : gap(padding) } as CSSProperties} />
        {href && !ctx.isEditing ? <a className="qb-card-link" href={href} aria-label="Open" {...linkTarget(link)} /> : null}
      </article>
    );
  },
});

export const Price = defineBlock({
  name: "Price",
  label: "Price",
  description: "Formatted price with optional compare-at (strike-through) and suffix like '/ month'.",
  category: "elements",
  icon: "euro",
  fields: {
    amount: f.number({ label: "Amount", min: 0, step: 0.01, default: 49 }),
    compareAt: f.number({ label: "Compare-at amount (0 = none)", min: 0, step: 0.01, default: 0 }),
    currency: f.select(["EUR", "USD", "GBP", "MAD"], { label: "Currency", default: "EUR", group: "advanced" }),
    prefix: f.text({ label: "Prefix", placeholder: "From" }),
    suffix: f.text({ label: "Suffix", placeholder: "/ month" }),
    size: f.select(["sm", "md", "lg"], { label: "Size", default: "md", group: "style" }),
  },
  render: ({ amount, compareAt, currency, prefix, suffix, size }, ctx) => {
    const fmt = new Intl.NumberFormat(ctx.metadata.locale ?? "en", {
      style: "currency",
      currency,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    });
    return (
      <p {...nodeRoot(ctx)} className="qb-price" data-size={size}>
        {prefix ? <span className="qb-muted">{prefix} </span> : null}
        <strong className="qb-font-display">{fmt.format(amount)}</strong>
        {compareAt > amount ? <s className="qb-muted">{fmt.format(compareAt)}</s> : null}
        {suffix ? <span className="qb-muted"> {suffix}</span> : null}
      </p>
    );
  },
});

export const Logo = defineBlock({
  name: "Logo",
  label: "Logo",
  description: "Brand logo image (or the site name as text) linking home.",
  category: "elements",
  icon: "aperture",
  fields: {
    image: f.media({ label: "Logo", translatableAlt: false }),
    text: f.text({ label: "Text fallback", translatable: false }),
    height: f.select(["sm", "md", "lg", "xl"], { label: "Height", default: "md", group: "style" }),
    link: f.link({ label: "Link", default: { kind: "page", value: "home" } }),
    ambient: ambientField(),
  },
  render: ({ image, text, height, link, ambient }, ctx) => {
    const img = resolveMedia(image, ctx.metadata);
    const label = text || ctx.metadata.site?.name || "Logo";
    const inner = img ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img {...imgSource(img.src, "320px", img.width)} alt={img.alt || label} />
    ) : (
      <span className="qb-font-display">{label}</span>
    );
    const href = resolveLink(link, ctx.metadata);
    return (
      <a {...nodeRoot(ctx)} className="qb-logo" data-size={height} data-ambient={ambientOf(ambient, ctx)} href={ctx.isEditing ? undefined : href} {...linkTarget(link)}>
        {inner}
      </a>
    );
  },
});

export const Avatar = defineBlock({
  name: "Avatar",
  label: "Avatar",
  description: "Round portrait with name and caption, or initials when no photo.",
  category: "elements",
  icon: "circle-user",
  fields: {
    photo: f.media({ label: "Photo" }),
    name: f.text({ label: "Name", default: "Mostapha H.", translatable: false }),
    caption: f.text({ label: "Caption", default: "Founder" }),
    size: f.select(["sm", "md", "lg"], { label: "Size", default: "md", group: "style" }),
  },
  render: ({ photo, name, caption, size }, ctx) => {
    const img = resolveMedia(photo, ctx.metadata);
    const initials = name
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    return (
      <div {...nodeRoot(ctx)} className="qb-avatar-block" data-size={size}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="qb-avatar" {...imgSource(img.src, "96px", img.width)} alt={img.alt || name} />
        ) : (
          <span className="qb-avatar" aria-hidden="true">
            {initials}
          </span>
        )}
        <span>
          <strong>{name}</strong>
          {caption ? <span className="qb-muted" style={{ display: "block" }}>{caption}</span> : null}
        </span>
      </div>
    );
  },
});

export const Specs = defineBlock({
  name: "Specs",
  label: "Specifications",
  description: "Technical sheet: label and value rows with an optional title above and a source note below.",
  category: "elements",
  icon: "ruler",
  fields: {
    title: f.text({ label: "Title", default: "Specifications" }),
    rows: f.list(
      {
        label: f.text({ label: "Label", default: "Capacity" }),
        value: f.text({ label: "Value", default: "" }),
      },
      { label: "Rows", summary: "label", itemLabel: "Row", default: [{ label: "Capacity", value: "" }, { label: "Dimensions", value: "" }] },
    ),
    note: f.text({ label: "Note below", multiline: true, description: "Source of the figures, or what is still to confirm." }),
    values: f.select(
      [
        { value: "body", label: "Body text" },
        { value: "mono", label: "Monospace" },
      ],
      { label: "Value font", default: "body", group: "style" },
    ),
    columns: f.select(["1", "2"], { label: "Columns on wide screens", default: "1", group: "style" }),
  },
  render: ({ title, rows, note, values, columns }, ctx) => (
    <div {...nodeRoot(ctx)} className="qb-specs" data-values={values} data-columns={columns}>
      {title ? <p className="qb-specs-title qb-font-accent">{title}</p> : null}
      <dl>
        {rows
          .filter((r) => r.label)
          .map((r, i) => (
            <div key={i}>
              <dt>{r.label}</dt>
              <dd>{r.value || "–"}</dd>
            </div>
          ))}
      </dl>
      {note ? <p className="qb-specs-note">{note}</p> : null}
    </div>
  ),
});

export const elementBlocks = [
  Eyebrow,
  Heading,
  Text,
  Button,
  ButtonGroup,
  Image,
  Video,
  Icon,
  Badge,
  Stat,
  Price,
  List,
  Specs,
  Logo,
  Avatar,
  QuoteBlock,
  Embed,
  Card,
];
export { iconNames };
