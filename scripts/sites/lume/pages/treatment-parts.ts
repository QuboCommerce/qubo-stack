import type { Breakpoint } from "@qubo/stylekit";
import { block, section, type Block } from "../../lib/build";
import { breaks, paragraph } from "../copy";
import { actionsCss, arrowLinks, bigButtons } from "./parts";

/** What the treatment and about pages share: full-width cards, inset columns, titles on the live line height. */

export const px = (v: number) => ({ v, u: "px" as const });
export const full = { v: 100, u: "%" as const };

type Steps<T> = { base: T } & Partial<Record<Exclude<Breakpoint, "base">, T>>;
type TuneSteps = Steps<Record<string, unknown>>;
type Step = 1 | 2 | 3 | 4 | 5 | 6;

const order: Breakpoint[] = ["base", "sm", "md", "lg", "xl", "2xl"];
const at = <T>(steps: Steps<T>, bp: Breakpoint): T =>
  order.slice(0, order.indexOf(bp) + 1).reduce((found, b) => (steps[b] === undefined ? found : steps[b]!), steps.base);

/** These cards touch the window and each other; the theme's page frame keeps a gutter and a gap. */
export const flush = { base: { ml: 0, mr: 0, mt: 0 } };

/** Text blocks avoid a short last line; the live site lets it happen. */
export const plainWrap = ".qb-prose { text-wrap: wrap; }";

/** The content column inside a full-width section: a side padding that becomes a fixed width. */
export const inset = (side: number, width: number, from: Breakpoint = "lg"): TuneSteps => ({
  base: { ml: side, mr: side },
  [from]: { width: px(width), ml: "auto", mr: "auto" },
});

/** Live line heights, one per size. The theme sets titles at 1.2 and the text font at 1.5; the difference goes into the margins. */
const sizes: Record<Step, { size: number; line: number }> = {
  1: { size: 18, line: 28 },
  2: { size: 20, line: 28 },
  3: { size: 24, line: 32 },
  4: { size: 30, line: 36 },
  5: { size: 36, line: 40 },
  6: { size: 48, line: 48 },
};

type TitleOptions = {
  level?: "h1" | "h2" | "h3";
  size: Steps<Step>;
  /** Space under the title. */
  mb: number | Steps<number>;
  /** Number of lines, where it is not one. */
  lines?: Partial<Record<Breakpoint, number>>;
  breaks?: Parameters<typeof breaks>[1];
  tune?: Partial<Record<Breakpoint, Record<string, unknown>>>;
  [field: string]: unknown;
};

export function title(text: string, { level = "h2", size, mb, lines, breaks: lineBreaks, tune, ...fields }: TitleOptions): Block {
  const gap = typeof mb === "number" ? { base: mb } : mb;
  const count: Steps<number> = { base: 1, ...lines };
  const margins = Object.fromEntries(
    order
      .filter((bp) => bp === "base" || size[bp] || gap[bp] !== undefined || count[bp] || tune?.[bp])
      .map((bp) => {
        const { size: font, line } = sizes[at(size, bp)];
        const diff = line - font * (fields.font === "body" ? 1.5 : 1.2);
        const round = (n: number) => Math.round(n * 100) / 100;
        return [bp, { mt: round(diff / 2), mb: round(diff * (at(count, bp) - 0.5) + at(gap, bp)), ...tune?.[bp] }];
      }),
  );
  return block("Heading", {
    text,
    level,
    size: Object.fromEntries(Object.entries(size).map(([bp, s]) => [bp, String(s)])),
    balance: false,
    ...(lineBreaks ? { breaks: breaks(text, lineBreaks) } : {}),
    tune: margins,
    ...fields,
  });
}

export const copyText = (body: string, { mb = 0, tune, ...fields }: { mb?: number; tune?: TuneSteps; [field: string]: unknown } = {}): Block =>
  block("Text", {
    body: body.startsWith("<") ? body : paragraph(body),
    size: "0",
    leading: "relaxed",
    measure: "full",
    tune: { ...tune, base: { ...(mb ? { mb } : {}), ...tune?.base } },
    ...fields,
  });

/** Paragraphs 16 px apart, each one its own text. The last one has no space under it. */
export const paragraphs = (texts: string[], fields: Record<string, unknown> = {}) => texts.map((t, i) => copyText(t, { mb: i < texts.length - 1 ? 16 : 0, ...fields }));

type Cta = {
  title: string;
  titleFields: Omit<TitleOptions, "mb">;
  titleGap: number;
  text: string;
  textFields: Record<string, unknown>;
  buttons: [string, string];
  links: { label: string; slug: string }[];
  section: Record<string, unknown>;
  /** Space above and below from the medium width up, where no spacing step has the live value. */
  extra?: number;
};

const stacked = (b: Block): Block => ({ ...b, props: { ...b.props, stackOnMobile: true } });

export function ctaSection(c: Cta): Block {
  const extra = c.extra ?? 0;
  return section(
    "Section",
    {
      align: "top",
      gap: "none",
      section: { scheme: "cream", shape: "card", width: "full", corners: { top: false, bottom: false }, anchorId: "cta", ...c.section },
      tune: flush,
      css: `${actionsCss}${plainWrap}`,
    },
    [
      block("Stack", { gap: "none", align: "top", tune: { base: { ml: 24, mr: 24 }, md: { mt: extra, mb: extra } } }, [
        title(c.title, { weight: "500", align: "center", mb: c.titleGap, ...c.titleFields }),
        copyText(c.text, { align: "center", tone: "80", mb: 32, ...c.textFields }),
        bigButtons([{ label: c.buttons[0], page: "booking" }, { label: c.buttons[1], page: "pricing" }]),
        stacked(arrowLinks(c.links.map((l) => ({ label: l.label, page: l.slug })), { base: { mt: 24 } })),
      ]),
    ],
  );
}
