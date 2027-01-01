import type { Breakpoint } from "@qubo/stylekit";
import { block, section, type Block } from "../../lib/build";
import { breaks, paragraph } from "../copy";
import { arrowLinks, bigButtons } from "./parts";

/** What the treatment and about pages share: full-width cards, inset columns, titles on the live line height. */

export const px = (v: number) => ({ v, u: "px" as const });
export const full = { v: 100, u: "%" as const };

type Steps<T> = { base: T } & Partial<Record<Exclude<Breakpoint, "base">, T>>;
type TuneSteps = Steps<Record<string, unknown>>;
type Step = 1 | 2 | 3 | 4 | 5 | 6;

/** Cream cards that run from edge to edge. The first one of a group stands right under the canvas section above it. */
export const firstCard = { section: { scheme: "cream", shape: "card", width: "full", gutter: "none" }, tune: { base: { mt: 0 } } };
/** A card that continues the one above it. */
export const nextCard = { section: { ...firstCard.section, join: "previous" } };

/** A full-width section on the brown canvas. The theme has no spotlight in the middle of a section, so sections that have one add it. */
export const onCanvas = { scheme: "canvas", shape: "band", width: "full", background: { surface: "grain-sand" } };
export const spotlight = (at: string, alpha: number) => `background-image: radial-gradient(circle at ${at}, rgb(162 121 96 / ${alpha}), transparent 70%);`;

/** A section on the brown canvas with one of the theme's lights. */
export const onLight = (surface: string) => ({ scheme: "canvas", shape: "bare", width: "full", background: { surface } });

/** Photos have a fine brown edge and a soft shadow. */
export const pictureFrame = (opacity: number) => ({ border: { width: 2, color: "medium-brown", opacity }, shadow: "lg" });

/** The content column inside a full-width section: a side padding that becomes a fixed width. */
export const inset = (side: number, width: number, from: Breakpoint = "lg"): TuneSteps => ({
  base: { ml: side, mr: side },
  [from]: { width: px(width), ml: "auto", mr: "auto" },
});

type TitleFields = {
  level?: "h1" | "h2" | "h3";
  size: Steps<Step>;
  breaks?: Parameters<typeof breaks>[1];
  tune?: Partial<Record<Breakpoint, Record<string, unknown>>>;
  [field: string]: unknown;
};

/** `mb` is the space under the title. */
type TitleOptions = TitleFields & { mb: number | Steps<number> };

export function title(text: string, { level = "h2", size, mb, breaks: lineBreaks, tune, ...fields }: TitleOptions): Block {
  const gap: Steps<number> = typeof mb === "number" ? { base: mb } : mb;
  const steps = new Set([...Object.keys(gap), ...Object.keys(tune ?? {})]) as Set<Breakpoint>;
  return block("Heading", {
    text,
    level,
    size: Object.fromEntries(Object.entries(size).map(([bp, s]) => [bp, String(s)])),
    wrap: "wrap",
    ...(lineBreaks ? { breaks: breaks(text, lineBreaks) } : {}),
    tune: Object.fromEntries([...steps].map((bp) => [bp, { ...(gap[bp] === undefined ? {} : { mb: gap[bp] }), ...tune?.[bp] }])),
    ...fields,
  });
}

export const copyText = (body: string, { mb = 0, tune, ...fields }: { mb?: number; tune?: TuneSteps; [field: string]: unknown } = {}): Block =>
  block("Text", {
    body: body.startsWith("<") ? body : paragraph(body),
    size: "0",
    leading: "relaxed",
    measure: "full",
    wrap: "wrap",
    tune: { ...tune, base: { ...(mb ? { mb } : {}), ...tune?.base } },
    ...fields,
  });

/** A paragraph under a page title, 18 and then 20 px. It is a Heading without a level: only that block takes the line height of its size from the theme. */
export const lead = (text: string, fields: Record<string, unknown> = {}): Block =>
  block("Heading", { text, level: "p", size: { base: "1", md: "2" }, font: "body", weight: "400", align: "center", wrap: "wrap", hyphens: "none", ...fields });

/** Paragraphs 16 px apart, each one its own text. The last one has no space under it. */
export const paragraphs = (texts: string[], fields: Record<string, unknown> = {}) => texts.map((t, i) => copyText(t, { mb: i < texts.length - 1 ? 16 : 0, ...fields }));

type Cta = {
  title: string;
  titleFields: TitleFields;
  titleGap: number;
  text: string;
  textFields: Record<string, unknown>;
  buttons: [string, string];
  links: { label: string; slug: string }[];
  section: Record<string, unknown>;
  tune?: TuneSteps;
  /** Space above and below from the medium width up, where no spacing step has the live value. */
  extra?: number;
};

type Banner = {
  anchorId: string;
  height: number;
  /** Surface of the theme with the light behind the text. */
  light: string;
  title: string;
  titleBreaks?: Parameters<typeof breaks>[1];
  level?: "h1" | "h2";
  titleGap: number;
  text: string;
  textFields?: Record<string, unknown>;
  /** Width of the text column from the medium and the large width up. */
  widths: { md: number; lg: number };
};

/** A title and one line of text in the middle of a light on the brown canvas. */
export const banner = (b: Banner): Block =>
  section("Section", { align: "top", gap: "none", section: { ...onLight(b.light), spacingTop: "none", spacingBottom: "none", anchorId: b.anchorId } }, [
    block("Stack", { gap: "none", align: "center", tune: { base: { minHeight: px(b.height), ml: 32, mr: 32 }, md: { width: px(b.widths.md), ml: "auto", mr: "auto" }, lg: { width: px(b.widths.lg) } } }, [
      block("Heading", { text: b.title, level: b.level ?? "h1", size: { base: "4", sm: "5", md: "6" }, weight: "500", shadow: "soft", align: "center", wrap: "wrap", hyphens: "none", ...(b.titleBreaks ? { breaks: breaks(b.title, b.titleBreaks) } : {}), tune: { base: { mb: b.titleGap } } }),
      lead(b.text, { shadow: "drop", ...b.textFields }),
    ]),
  ]);

export function ctaSection(c: Cta): Block {
  const extra = c.extra ?? 0;
  return section(
    "Section",
    { align: "top", gap: "none", section: { ...nextCard.section, corners: { top: false, bottom: false }, anchorId: "cta", ...c.section }, ...(c.tune ? { tune: c.tune } : {}) },
    [
      block("Stack", { gap: "none", align: "top", tune: { base: { ml: 24, mr: 24 }, md: { mt: extra, mb: extra } } }, [
        title(c.title, { weight: "500", align: "center", mb: c.titleGap, ...c.titleFields }),
        copyText(c.text, { align: "center", tone: "80", mb: 32, ...c.textFields }),
        bigButtons([{ label: c.buttons[0], page: "booking" }, { label: c.buttons[1], page: "pricing" }], { base: { maxWidth: px(360) }, sm: { maxWidth: full } }),
        arrowLinks(c.links.map((l) => ({ label: l.label, page: l.slug })), { base: { mt: 24 } }),
      ]),
    ],
  );
}
