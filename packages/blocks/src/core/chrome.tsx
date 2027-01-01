import { frameLength } from "@qubo/stylekit";
import { imgSource } from "./image";
import type { CSSProperties, ReactNode } from "react";
import { nodeRoot, resolveMedia, type BlockContext } from "./context";
import { entranceOptions, f, type InferValues } from "./fields";
import { hasOverrides, mapResponsive, responsiveStyle, toResponsive } from "./responsive";
import { SurfaceLayers } from "./surface";

/**
 * Section Chrome — the settings every section gets for free.
 *
 * Shopify makes each section author re-declare "background", "padding",
 * "section id"… so every section ends up slightly different. Here they are
 * declared once; add a control here and every section in every site gains it.
 */
export const edgeShapes = ["none", "angle", "curve", "wave", "zigzag", "arch", "torn"] as const;
export const artMotions = ["none", "float", "parallax", "spin"] as const;
export const sectionShapes = ["inherit", "band", "card", "bare"] as const;
export type SectionShape = (typeof sectionShapes)[number];
export type EdgeShape = (typeof edgeShapes)[number];

export const sectionChromeFields = {
  scheme: f.scheme({ label: "Color scheme", description: "Named palette from the theme. Empty inherits the page scheme." }),
  width: f.responsive(f.select(["narrow", "content", "wide", "full"], { label: "Width", default: "content", group: "layout" })),
  inset: f.toggle({ label: "Keep content off the screen edge", description: "For full width: text keeps the side space of other sections, backgrounds still run to the edge.", default: false, group: "layout" }),
  spacingTop: f.responsive(f.step("space", { label: "Top spacing", default: "xl", group: "layout" })),
  spacingBottom: f.responsive(f.step("space", { label: "Bottom spacing", default: "xl", group: "layout" })),
  shape: f.select(sectionShapes, {
    label: "Shape",
    description: "Band runs edge to edge, card sits inside the page gutters, bare has no background of its own. Inherit follows the theme's page frame.",
    default: "inherit",
    group: "layout",
  }),
  corners: f.group(
    {
      top: f.toggle({ label: "Round the top", default: true }),
      bottom: f.toggle({ label: "Round the bottom", default: true }),
    },
    { label: "Card corners", group: "layout" },
  ),
  radius: f.responsive(f.length("radius", { label: "Card corner size", empty: "Theme", group: "layout", default: null })),
  gutter: f.select(
    [
      { value: "inherit", label: "Theme" },
      { value: "none", label: "None" },
    ],
    { label: "Card side space", description: "None lets this card run to the edges of the page.", default: "inherit", group: "layout" },
  ),
  join: f.select(
    [
      { value: "none", label: "No" },
      { value: "previous", label: "To the card above" },
    ],
    { label: "Join", description: "Closes the gap and squares the corners between two cards, so they read as one. Give both the same color scheme; a surface or picture still belongs to its own section.", default: "none", group: "layout" },
  ),
  clip: f.toggle({ label: "Clip to the card", description: "Turn off to let artwork reach outside a card.", default: true, group: "layout" }),
  background: f.group(
    {
      media: f.media({ label: "Background media", accept: "any", translatableAlt: false }),
      overlay: f.number({ label: "Overlay", min: 0, max: 90, step: 5, unit: "%", default: 0 }),
      fit: f.select(["cover", "contain"], { label: "Fit", default: "cover" }),
      gradient: f.preset("gradient", { label: "Gradient", description: "Theme gradient painted over the background, in this section's colours." }),
      texture: f.preset("gradient", { label: "Texture", description: "A second, fine layer on top of the gradient: brushed lines, grain, ruling." }),
      surface: f.preset("surface", { label: "Surface", description: "Theme surface painted over the gradient and texture: grain, spotlights, layered artwork." }),
    },
    { label: "Background", group: "style" },
  ),
  edges: f.group(
    {
      top: f.select(edgeShapes, { label: "Top edge", default: "none" }),
      bottom: f.select(edgeShapes, { label: "Bottom edge", default: "none" }),
      height: f.step("space", { label: "Edge height", default: "lg", min: "sm", max: "3xl" }),
    },
    { label: "Edges", group: "style" },
  ),
  art: f.group(
    {
      media: f.media({ label: "Artwork", translatableAlt: false }),
      placement: f.anchor({ label: "Placement", default: "top-right" }),
      size: f.number({ label: "Size", min: 5, max: 100, step: 5, unit: "%", default: 30 }),
      opacity: f.number({ label: "Opacity", min: 0, max: 100, step: 5, unit: "%", default: 100 }),
      motion: f.select(artMotions, { label: "Motion", default: "none" }),
    },
    { label: "Section art", group: "style", audience: "builder" },
  ),
  entrance: f.select(entranceOptions, { label: "Entrance animation", default: "inherit", group: "style" }),
  effect: f.preset("effect", { label: "Effect", description: "Ambient effect behind the content (snow, particles, aurora, grain)." }),
  hideOn: f.group(
    {
      mobile: f.toggle({ label: "Hide on mobile" }),
      tablet: f.toggle({ label: "Hide on tablet" }),
      desktop: f.toggle({ label: "Hide on desktop" }),
      standalone: f.toggle({ label: "Hide in the installed app" }),
      browser: f.toggle({ label: "Hide in the browser (installed app only)" }),
    },
    { label: "Visibility", group: "advanced" },
  ),
  anchorId: f.anchorId(),
  locked: f.toggle({
    label: "Lock section",
    description: "Prevents merchants from moving or deleting this section.",
    group: "advanced",
    audience: "builder",
  }),
};

export const sectionChrome = f.group(sectionChromeFields, { label: "Section", collapsed: false });
export type SectionChromeValue = InferValues<typeof sectionChromeFields>;

const chromeMigration = toResponsive("width", "spacingTop", "spacingBottom");
export const chromeToResponsive = (props: Record<string, unknown>) =>
  props.section && typeof props.section === "object" ? { ...props, section: chromeMigration(props.section as Record<string, unknown>) } : props;

const spaceVar = (step: string) => `var(--qb-gap-${step})`;
const containers = { narrow: "44rem", content: "72rem", wide: "88rem", full: "none" } as const;

// Edge paths in a 100×10 box, drawn in the section's own background colour
// and protruding outside it (bottom edge below, top edge mirrored above).
const edgePaths: Record<Exclude<EdgeShape, "none">, string> = {
  angle: "M0,0 H100 L0,10 Z",
  curve: "M0,0 H100 Q50,20 0,0 Z",
  wave: "M0,0 H100 V3 C80,12 60,-2 40,6 C25,12 10,4 0,7 Z",
  zigzag: `M0,0 H100 V2 ${Array.from({ length: 20 }, (_, i) => `L${100 - (i * 5 + 2.5)},${i % 2 ? 2 : 10}`).join(" ")} L0,2 Z`,
  arch: "M0,0 H100 V0 C75,13 25,13 0,0 Z",
  torn: "M0,0 H100 V3 L96,6 L91,4 L86,8 L80,5 L74,7 L69,3 L63,6 L57,4 L50,8 L44,5 L38,7 L33,4 L27,6 L21,3 L15,7 L9,4 L4,6 L0,4 Z",
};

function Edge({ side, shape }: { side: "top" | "bottom"; shape: EdgeShape }) {
  if (shape === "none") return null;
  return (
    <svg className="qb-edge" data-edge-side={side} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
      <path d={edgePaths[shape]} fill="currentColor" />
    </svg>
  );
}

const anchorToPosition: Record<string, CSSProperties> = {
  "top-left": { top: 0, left: 0 },
  top: { top: 0, left: "50%", translate: "-50% 0" },
  "top-right": { top: 0, right: 0 },
  left: { top: "50%", left: 0, translate: "0 -50%" },
  center: { top: "50%", left: "50%", translate: "-50% -50%" },
  right: { top: "50%", right: 0, translate: "0 -50%" },
  "bottom-left": { bottom: 0, left: 0 },
  bottom: { bottom: 0, left: "50%", translate: "-50% 0" },
  "bottom-right": { bottom: 0, right: 0 },
};

/** The site header spans the page in both frame modes, unless it picks a shape itself. */
const sectionShape = (type: string, shape: SectionShape | undefined, ctx: BlockContext): Exclude<SectionShape, "inherit"> => {
  if (shape && shape !== "inherit") return shape;
  return ctx.metadata.theme?.frame.mode === "cards" && type !== "SiteHeader" ? "card" : "band";
};

const roundedSides = (corners: Partial<SectionChromeValue["corners"]> | undefined) => {
  const top = corners?.top !== false;
  const bottom = corners?.bottom !== false;
  return top && bottom ? undefined : top ? "top" : bottom ? "bottom" : "none";
};

export function SectionChrome({
  type,
  value,
  ctx,
  children,
}: {
  type: string;
  value: Partial<SectionChromeValue> | undefined;
  ctx: BlockContext;
  children: ReactNode;
}) {
  const v = { ...defaultChrome, ...value };
  const bg = resolveMedia(v.background?.media, ctx.metadata);
  const gradient = v.background?.gradient || "";
  const texture = v.background?.texture || "";
  const effect = v.effect ? ctx.metadata.theme?.effects.presets.find((e) => e.id === v.effect) : undefined;
  const art = resolveMedia(v.art?.media, ctx.metadata);
  const isVideo = bg && /\.(mp4|webm|mov)(\?|$)/i.test(bg.src);
  const shape = sectionShape(type, v.shape, ctx);
  const card = shape === "card";
  // An edge is drawn in the section's own background, which a bare section does not have.
  const edges = shape === "bare" ? undefined : v.edges;
  const hasEdges = (edges?.top ?? "none") !== "none" || (edges?.bottom ?? "none") !== "none";
  // One width for the whole page keeps the attribute the theme CSS reads.
  const steppedWidth = hasOverrides(v.width);
  const responsive = responsiveStyle({
    "section-pt": mapResponsive(v.spacingTop, spaceVar),
    "section-pb": mapResponsive(v.spacingBottom, spaceVar),
    ...(card ? { "section-radius": mapResponsive(v.radius, (r) => (r ? frameLength(r, "radius") : undefined)) } : {}),
    ...(steppedWidth
      ? {
          container: mapResponsive(v.width, (w) => containers[w]),
          gutter: mapResponsive(v.width, (w) => (w === "full" && !v.inset ? "0px" : "var(--qb-gap-sm)")),
          backdrop: mapResponsive(v.width, (w) => (w === "full" ? "0px" : "var(--qb-media-radius)")),
        }
      : {}),
  });
  const style = {
    ...responsive.style,
    ...(hasEdges ? { "--qb-edge-height": `var(--qb-gap-${edges?.height ?? "lg"})` } : {}),
  } as CSSProperties;

  return (
    <section
      {...nodeRoot(ctx)}
      id={v.anchorId || undefined}
      className={["qb-section", responsive.className].filter(Boolean).join(" ")}
      data-block={type}
      data-scheme={v.scheme || (card ? ctx.metadata.theme?.defaultScheme : undefined) || undefined}
      data-shape={shape === "band" ? undefined : shape}
      data-corners={card ? roundedSides(v.corners) : undefined}
      data-gutter={card && v.gutter === "none" ? "none" : undefined}
      data-join={(card && v.join === "previous") || undefined}
      data-clip={(card && v.clip !== false) || undefined}
      data-width={steppedWidth ? undefined : v.width.base}
      data-inset={(!steppedWidth && v.width.base === "full" && v.inset) || undefined}
      data-entrance={v.entrance === "inherit" ? undefined : v.entrance}
      data-edges={hasEdges || undefined}
      data-hide-mobile={v.hideOn?.mobile || undefined}
      data-hide-tablet={v.hideOn?.tablet || undefined}
      data-hide-desktop={v.hideOn?.desktop || undefined}
      data-hide-standalone={v.hideOn?.standalone || undefined}
      data-hide-browser={v.hideOn?.browser || undefined}
      style={style}
    >
      {bg ? (
        <div className="qb-section-bg" aria-hidden="true">
          {isVideo ? (
            <video src={bg.src} autoPlay muted loop playsInline style={{ objectFit: v.background.fit }} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...imgSource(bg.src, "100vw", bg.width)} alt="" style={{ objectFit: v.background.fit, objectPosition: bg.objectPosition }} />
          )}
          {v.background.overlay > 0 ? (
            <div
              style={{ position: "absolute", inset: 0, background: "var(--qb-background)", opacity: v.background.overlay / 100 }}
            />
          ) : null}
        </div>
      ) : null}
      {gradient ? <div className="qb-section-gradient" data-gradient={gradient} aria-hidden="true" /> : null}
      {texture ? <div className="qb-section-gradient" data-gradient={texture} aria-hidden="true" /> : null}
      <SurfaceLayers theme={ctx.metadata.theme} surface={v.background?.surface} />
      {effect ? <div className="qb-effect" data-effect={effect.id} data-effect-kind={effect.kind} data-effect-scope="section" aria-hidden="true" /> : null}
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="qb-section-art"
          {...imgSource(art.src, `${v.art.size}vw`, art.width)}
          alt=""
          aria-hidden="true"
          data-art-motion={v.art.motion && v.art.motion !== "none" ? v.art.motion : undefined}
          style={{ ...anchorToPosition[v.art.placement], width: `${v.art.size}%`, opacity: v.art.opacity / 100 }}
        />
      ) : null}
      <Edge side="top" shape={edges?.top ?? "none"} />
      <div className="qb-container">{children}</div>
      <Edge side="bottom" shape={edges?.bottom ?? "none"} />
    </section>
  );
}

const defaultChrome = sectionChrome.default;
