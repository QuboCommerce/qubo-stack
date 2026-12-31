import { breakpointNames, breakpoints } from "@qubo/stylekit";
import type { CSSProperties } from "react";
import { defineBlock, f, imgSource, mapResponsive, nodeRoot, resolveMedia, stepVars, type Responsive } from "../core";
import { aspectOptions, Empty, radiusOptions } from "./shared";

/** Average card width in px. */
const cardWidths = { sm: 200, md: 300, lg: 400, xl: 500 } as const;
type ClusterSize = keyof typeof cardWidths;

const staggers = { none: 0, soft: 0.1, strong: 0.35 } as const;

export type ClusterOptions = {
  spread: number;
  depth: boolean;
  swapDepth: boolean;
  drop: { left: number; right: number };
  parallax: keyof typeof staggers;
};

/** Where a card stands. x, y and z in card widths, `rx` and `ry` in degrees. */
export type ClusterSlot = { x: number; y: number; z: number; s: number; rx: number; ry: number };

export type ClusterLayout = {
  slots: ClusterSlot[];
  /** Width of each picture and the height they share, in card widths. */
  widths: number[];
  cardHeight: number;
  /** Room the whole cluster takes, in card widths. */
  fit: number;
  height: number;
};

const round = (n: number) => Math.round(n * 1e4) / 1e4 || 0;

/**
 * Places one to four cards of the given width/height ratios. Everything is in
 * card widths, so CSS scales the cluster by one length. Cards share a height
 * and are one card width wide on average.
 */
export function clusterLayout(ratios: number[], { spread, depth, swapDepth, drop, parallax }: ClusterOptions): ClusterLayout {
  const n = ratios.length;
  const mean = ratios.reduce((a, b) => a + b, 0) / n;
  const widths = ratios.map((r) => r / mean);
  const h = 1 / mean;

  // Neighbours touch at 80; above that there is a gap.
  const distance = (spread / 100) * 1.25;
  // Overlapping cards need a stronger pose to read as front and back than cards side by side.
  const pose = Math.min(1, Math.max(0, (1.1 - distance) / 0.26));
  const front = 1 + 0.04 * pose;
  const back = 0.92 - 0.02 * pose;
  const turn = 8 + 4 * pose;
  const lean = 2 * pose;

  const columns = n === 1 ? [0] : n === 2 ? [-0.5, 0.5] : n === 3 ? [-1, 0, 1] : [-0.5, 0.5, -0.5, 0.5];
  const rowGap = distance >= 1 ? h + distance - 1 : h * distance;
  const inFront = n === 1 ? [true] : n === 2 ? [true, false] : n === 3 ? [false, true, false] : [true, false, false, true];
  const stagger = n === 4 ? [0, 0.5, -0.3, 1] : [0, 1, 0];

  const slots = columns.map((column, i): ClusterSlot => {
    const side = Math.sign(column);
    const near = inFront[i] !== swapDepth;
    const posed = depth && n > 1;
    // The one card in front of a pair, or in the middle of three, faces the visitor.
    const turned = posed && side !== 0 && !(n === 2 && near);
    const row = n === 4 ? (i < 2 ? -0.5 : 0.5) * rowGap : 0;
    const dropped = side < 0 ? drop.left : side > 0 ? drop.right : 0;
    return {
      x: column * distance,
      y: row + h * (dropped / 100 + staggers[parallax] * stagger[i]!),
      // Nothing stands before the page, so a tilt's perspective never enlarges a card.
      // The small step per card settles who is on top where two would share a plane.
      z: (posed && !near ? -0.24 : 0) - (n - 1 - i) * 0.002,
      s: posed ? (near ? front : back) : 1,
      rx: turned ? side * lean : 0,
      ry: turned ? -side * turn : 0,
    };
  });

  const top = Math.min(...slots.map((s) => s.y + (h * (1 - s.s)) / 2));
  const bottom = Math.max(...slots.map((s) => s.y + (h * (1 + s.s)) / 2));
  const widest = Math.max(...widths);
  return {
    slots: slots.map((s) => ({ ...s, y: s.y - top })),
    widths,
    cardHeight: h,
    // Any picture may end up in any place, so the widest one counts everywhere.
    fit: 2 * Math.max(...slots.map((s) => Math.abs(s.x) + (widest * s.s) / 2)),
    height: bottom - top,
  };
}

const ratioOf = (aspect: string) => {
  const [w, h] = aspect.split("/").map(Number);
  return w! / h!;
};

/** The `sizes` of a picture that takes `share` card widths. */
const sizesOf = (size: Responsive<ClusterSize>, fit: number, share: number) =>
  [...breakpointNames]
    .reverse()
    .filter((bp) => size[bp])
    .map((bp) => `${bp === "base" ? "" : `(min-width: ${breakpoints[bp]}px) `}min(${Math.ceil(cardWidths[size[bp]!] * share)}px, ${Math.ceil((100 / fit) * share)}vw)`)
    .join(", ");

const angle = (label: string, value: number) => f.number({ label, default: value, min: -30, max: 30, step: 1, unit: "°", group: "style" });
const dropField = (label: string) => f.number({ label, default: 0, min: 0, max: 40, step: 1, unit: "%" });

/**
 * Cards are laid out at the size they are drawn, so the browser picks the right
 * image variant. The places live in `--qb-slot-*` variables on each card;
 * `runtime/cluster.ts` hands them around to rotate the cluster.
 */
export const ImageCluster = defineBlock({
  name: "ImageCluster",
  label: "Image cluster",
  description: "One to four pictures arranged as overlapping or spread cards, with depth, tilt and an optional rotation. Two make a pair, three a trio, four a square.",
  category: "elements",
  icon: "images",
  keywords: ["gallery", "orbit", "stack", "collage", "carousel", "3d", "cards"],
  fields: {
    images: f.list({ image: f.media({ label: "Image" }) }, { label: "Images", min: 1, max: 4, itemLabel: "Image", default: [{ image: null }, { image: null }, { image: null }] }),
    size: f.responsive(
      f.select(
        [
          { value: "sm", label: "S" },
          { value: "md", label: "M" },
          { value: "lg", label: "L" },
          { value: "xl", label: "XL" },
        ],
        { label: "Card size", default: "md", group: "style", description: "About 200, 300, 400 or 500 px wide per card. Shrinks when the cluster would not fit." },
      ),
    ),
    aspect: f.select(aspectOptions, { label: "Aspect ratio", default: "auto", group: "style" }),
    radius: f.select(radiusOptions, { label: "Corners", default: "lg", group: "style" }),
    shadow: f.select(["none", "sm", "md", "lg"], { label: "Shadow", default: "md", group: "style" }),
    border: f.toggle({ label: "Border", group: "style" }),
    spread: f.number({ label: "Spread", default: 65, min: 0, max: 100, step: 1, unit: "%", group: "layout", description: "How far apart the cards stand. Below 80 they overlap." }),
    depth: f.toggle({ label: "Depth", default: true, group: "layout", description: "One card larger and in front, the others smaller and behind." }),
    swapDepth: f.toggle({ label: "Swap front and back", group: "layout", description: "With three: the sides in front, the middle behind." }),
    drop: f.group({ left: dropField("Left"), right: dropField("Right") }, { label: "Lower the sides", group: "layout", description: "In percent of the card height." }),
    parallax: f.select(["none", "soft", "strong"], { label: "Stagger", default: "none", group: "layout", description: "Moves every other card down." }),
    tilt: f.select(
      [
        { value: "none", label: "None" },
        { value: "static", label: "Fixed" },
        { value: "pointer", label: "Follows the mouse" },
      ],
      { label: "Tilt", default: "none", group: "style" },
    ),
    tiltX: angle("Tilt up and down", 4),
    tiltY: angle("Tilt left and right", 6),
    hover: f.select(
      [
        { value: "none", label: "None" },
        { value: "lift", label: "Lift" },
        { value: "spread", label: "Spread" },
      ],
      { label: "Hover", default: "none", group: "style" },
    ),
    rotate: f.select(
      [
        { value: "none", label: "None" },
        { value: "cycle", label: "In turn" },
        { value: "shuffle", label: "Random" },
      ],
      { label: "Swap places", default: "none", group: "style", description: "Cards change places on a timer, or on a click. Off when the visitor prefers less motion." },
    ),
    interval: f.duration({ label: "Time between swaps", default: 8000, min: 2000, max: 20000 }),
  },
  render: ({ images, size, aspect, radius, shadow, border, spread, depth, swapDepth, drop, parallax, tilt, tiltX, tiltY, hover, rotate, interval }, ctx) => {
    const cards = images.flatMap(({ image }) => resolveMedia(image, ctx.metadata) ?? []).slice(0, 4);
    if (!cards.length) return <Empty label="Choose images" ctx={ctx} minHeight={180} root={nodeRoot(ctx)} />;
    const natural = cards.map((c) => (c.width && c.height ? c.width / c.height : undefined));
    const ratios = natural.map((r) => (aspect !== "auto" ? ratioOf(aspect) : (r ?? 2 / 3)));
    const layout = clusterLayout(ratios, { spread, depth, swapDepth, drop, parallax });
    const largest = Math.max(...layout.slots.map((s) => s.s));
    const moves = cards.length > 1;
    return (
      <div
        {...nodeRoot(ctx)}
        className="qb-cluster"
        data-tilt={tilt !== "none" ? tilt : undefined}
        data-tilt-max={tilt === "pointer" ? `${tiltX} ${tiltY}` : undefined}
        data-hover={hover !== "none" ? hover : undefined}
        data-rotate={moves && rotate !== "none" ? rotate : undefined}
        data-interval={moves && rotate !== "none" ? interval : undefined}
        style={stepVars("cluster-w", mapResponsive(size, (s) => `${cardWidths[s]}px`))}
      >
        <div
          className="qb-cluster-stage"
          style={
            {
              "--qb-cluster-fit": round(layout.fit),
              "--qb-cluster-height": round(layout.height),
              "--qb-card-height": round(layout.cardHeight),
              ...(tilt === "static" ? { "--qb-tilt-x": `${tiltX}deg`, "--qb-tilt-y": `${tiltY}deg` } : {}),
            } as CSSProperties
          }
        >
          {cards.map((card, i) => {
            const { x, y, z, s, rx, ry } = layout.slots[i]!;
            // A picture wider than its card is cropped, so it is drawn wider than the card.
            const share = layout.widths[i]! * largest * Math.max(1, (natural[i] ?? 0) / ratios[i]!);
            return (
              <div
                key={i}
                className="qb-cluster-card"
                style={
                  {
                    "--qb-card-width": round(layout.widths[i]!),
                    "--qb-slot-x": round(x),
                    "--qb-slot-y": round(y),
                    "--qb-slot-z": round(z),
                    "--qb-slot-scale": round(s),
                    "--qb-slot-side": Math.sign(x),
                    "--qb-slot-rx": `${round(rx)}deg`,
                    "--qb-slot-ry": `${round(ry)}deg`,
                  } as CSSProperties
                }
              >
                <div
                  className="qb-cluster-face"
                  data-border={border || undefined}
                  style={{ borderRadius: `var(--qb-radius-${radius})`, boxShadow: shadow !== "none" ? `var(--qb-shadow-${shadow}, none)` : undefined }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    {...imgSource(card.src, sizesOf(size, layout.fit, share), card.width)}
                    alt={card.alt}
                    width={card.width}
                    height={card.height}
                    loading="lazy"
                    draggable={false}
                    style={{ objectPosition: card.objectPosition }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  },
});

export const clusterBlocks = [ImageCluster];
