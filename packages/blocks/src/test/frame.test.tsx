import { lumeTheme, type Theme } from "@qubo/stylekit";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { migrateDocument } from "../core";
import { blockCss, documentFontUses, registry } from "../library";

const image = { url: "https://example.com/a.jpg", alt: "Room" };
const html = (type: string, props: Record<string, unknown>, theme: Theme = lumeTheme) => {
  const def = registry.get(type)!;
  return renderToString(def.component({ ...def.defaults, id: "n", ...props, puck: { metadata: { theme } } }) as never);
};
const migrated = (type: string, props: Record<string, unknown>) =>
  migrateDocument({ root: { props: {} }, content: [{ type, props: { id: "n", _v: 1, ...props } }] }, registry).data.content[0]!.props as Record<string, unknown>;

describe("picture frame", () => {
  it("draws a theme shadow, a border and corners that differ per width", () => {
    const props = { radius: { base: { step: "none" }, lg: { px: 28 } }, shadow: "glow", border: { width: 2, color: "medium-brown", opacity: 20 } };
    for (const [type, media] of [["Image", { image }], ["Video", { video: { url: "https://example.com/a.mp4" }, overlay: () => null }], ["ImageCluster", { images: [{ image }] }]] as const) {
      const out = html(type, { ...media, ...props });
      expect(out, type).toContain("qb-frame qb-r-radius");
      expect(out, type).toContain("--qb-r-radius-lg:28px");
      expect(out, type).toContain("--qb-frame-shadow:var(--qb-shadow-glow, none)");
      expect(out, type).toContain("border:2px solid color-mix(in srgb, var(--qb-color-medium-brown) 20%, transparent)");
    }
  });

  it("has no shadow or border until one is chosen", () => {
    expect(html("Image", { image })).not.toMatch(/frame-shadow|border:/);
  });

  it("migrates the old corners, shadow and border switch", () => {
    expect(migrated("Image", { radius: "md" })).toMatchObject({ radius: { base: { step: "md" } } });
    expect(migrated("Video", { radius: "none", shadow: "none" })).toMatchObject({ radius: { base: { step: "none" } }, shadow: "" });
    expect(migrated("Video", { shadow: "lg" })).toMatchObject({ shadow: "lg" });
    expect(migrated("ImageCluster", { radius: "xl", shadow: "none", border: true })).toMatchObject({ radius: { base: { step: "xl" } }, shadow: "", border: { width: 1, color: "" } });
    expect(migrated("ImageCluster", { border: false })).toMatchObject({ border: { width: 0 } });
  });

  it("gives every block with corners the same shape", () => {
    const now = { base: { step: "sm" } };
    for (const type of ["Container", "Embed", "Booking", "Gallery", "ArticleGallery"]) expect(migrated(type, { radius: "sm" }), type).toMatchObject({ radius: now });
    for (const type of ["Hero", "SplitMedia"]) expect(migrated(type, { mediaRadius: "sm" }), type).toMatchObject({ mediaRadius: now });
    expect(migrated("Container", { shadow: "none", border: true })).toMatchObject({ shadow: "", border: true });

    const steps = { base: { step: "none" }, lg: { px: 28 } };
    expect(html("Container", { radius: steps, content: () => null })).toMatch(/qb-box qb-r-corners[^>]*--qb-r-corners-lg:28px/);
    expect(html("Gallery", { radius: steps, images: [{ image }] })).toMatch(/qb-gallery qb-r-media-radius[^>]*--qb-r-media-radius-lg:28px/);
  });

  it("joins the header's steps and own sizes into one length", () => {
    const header = (props: Record<string, unknown>) => migrated("SiteHeader", { _v: 3, ...props });
    expect(header({ linkSpacing: { base: "md", lg: "xl", xl: "custom" }, linkSpacingPx: { base: 32, md: 40, xl: 105, "2xl": 153 } }).linkSpacing).toEqual({
      base: { step: "md" }, lg: { step: "xl" }, xl: { px: 105 }, "2xl": { px: 153 },
    });
    expect(header({ linkSpacing: { base: "custom" } }).linkSpacing).toEqual({ base: { px: 32 } });
    expect(header({ linkSpacing: { base: "auto" }, linkSpacingPx: { base: 20 } }).linkSpacing).toEqual({ base: null });
    expect(header({ sheet: { radius: "custom", radiusPx: 24, blur: 8 } }).sheet).toMatchObject({ radius: { px: 24 }, blur: 8 });
    expect(header({ sheet: { radius: "auto", radiusPx: 24 } }).sheet).toMatchObject({ radius: null });
    expect(header({ sheet: { radius: "none" } }).sheet).toMatchObject({ radius: { step: "none" } });
    expect(header({ sheet: { radius: "lg" } }).sheet).not.toHaveProperty("radiusPx");
  });
});

describe("type and wrapping", () => {
  const withLeading = { ...lumeTheme, typeset: { ...lumeTheme.typeset, scale: { ...lumeTheme.typeset.scale, steps: { ...lumeTheme.typeset.scale.steps, "4": { base: 30, lineHeight: 1.2 } } } } } as Theme;

  const withoutLeading = { ...lumeTheme, typeset: { ...lumeTheme.typeset, scale: { ...lumeTheme.typeset.scale, steps: {} } } } as Theme;

  it("uses the line height of the step only in a theme that has one", () => {
    expect(html("Heading", { text: "A", size: { base: "4" } }, withLeading)).toContain("--qb-type-leading:var(--qb-step-4-leading)");
    expect(html("Text", { body: "A", size: { base: "-1", md: "4" } }, withLeading)).toContain("--qb-r-leading:var(--qb-step-n1-leading)");
    expect(html("Heading", { text: "A", size: { base: "4" } }, withoutLeading)).not.toContain("--qb-type-leading");
  });

  it("gives text at a step the line height of that step, unless the block sets its own", () => {
    for (const cls of [".qb-prose", ".qb-intro", ".qb-quote-text"]) expect(blockCss).toMatch(new RegExp(`:where\\([^)]*\\${cls}[,)].*line-height: var\\(--qb-type-leading, inherit\\)`));
    expect(blockCss).toContain("--qb-type-leading: var(--qb-step-1-leading)");
    expect(blockCss).toContain(".qb-t-leading.qb-t-leading { line-height: var(--qb-t-leading); }");
    expect(html("Process", { header: { ...registry.get("Process")!.defaults.header as object, title: "Explore", titleSize: "3" } })).toContain("font-size:var(--qb-step-3);--qb-type-leading:var(--qb-step-3-leading)");
    expect(html("Process", {})).toContain("font-size:var(--qb-step-1);--qb-type-leading:var(--qb-step-1-leading)");
  });

  it("chooses wrapping and hyphens, and migrates the balance switch", () => {
    expect(html("Heading", { text: "A" })).toContain("text-wrap:balance");
    const out = html("Heading", { text: "A", wrap: "pretty", hyphens: "none" });
    expect(out).toContain("text-wrap:pretty");
    expect(out).toContain("hyphens:none");
    expect(migrated("Heading", { balance: false, tracking: "tight" })).toMatchObject({ wrap: "wrap", tracking: { base: "tight" } });
    expect(migrated("Heading", { balance: false })).not.toHaveProperty("balance");
    expect(migrated("Heading", {})).toMatchObject({ wrap: "balance" });
  });

  it("leaves letter spacing to the theme on the widths set to it", () => {
    const out = html("Heading", { text: "A", tracking: { base: "inherit", md: "tight", xl: "inherit" } });
    expect(out).toContain("qb-t-tracking-md qb-t-tracking-lg");
    expect(out).not.toMatch(/qb-t-tracking-(base|sm|xl)|qb-t-tracking /);
  });

  it("loads the italic font for a highlight set in italic", () => {
    const theme = { ...lumeTheme, decor: [...lumeTheme.decor.filter((d) => d.kind !== "italic"), { id: "slant", name: "Slant", kind: "italic", color: { role: "heading", alpha: 1 } }] } as Theme;
    const use = (preset: string) =>
      documentFontUses({ root: { props: {} }, content: [{ type: "Heading", props: { ...registry.get("Heading")!.defaults, id: "h", text: "A b", decor: { preset, match: "b", ranges: [] } } }] }, registry, theme);
    expect(use("slant").some((u) => u.italic)).toBe(true);
    expect(use("").some((u) => u.italic)).toBe(false);
  });
});

describe("layout and controls", () => {
  it("keeps the label of an icon-only button for screen readers, and shows it without an icon", () => {
    const out = html("Button", { label: "Copy", icon: "copy", iconOnly: true, size: "xl" });
    expect(out).toContain('data-icon-only="true"');
    expect(out).toContain('<span class="qb-sr-only">Copy</span>');
    expect(html("Button", { label: "Copy", icon: "", iconOnly: true })).not.toMatch(/icon-only|sr-only/);
  });

  it("turns the alignment of a stack with its direction", () => {
    const Items = ({ className, style }: { className: string; style: object }) => <div className={className} style={style} />;
    const stack = (props: object) => html("Stack", { items: Items, align: { base: "top-center" }, ...props });
    expect(stack({ direction: { base: "column" } })).toContain("justify-content:flex-start;align-items:center");
    const turned = stack({ direction: { base: "column", md: "row" } });
    expect(turned).toContain("--qb-r-justify:flex-start");
    expect(turned).toContain("--qb-r-justify-md:center");
    expect(turned).toContain("--qb-r-items-md:flex-start");
  });

  it("varies the grid gap per width", () => {
    const Items = ({ className, style }: { className: string; style: object }) => <div className={className} style={style} />;
    expect(migrated("Grid", { gap: "lg" })).toMatchObject({ gap: { base: "lg" } });
    expect(html("Grid", { items: Items, gap: { base: "sm", lg: "lg" } })).toContain("--qb-r-gap-lg:var(--qb-gap-lg)");
  });

  it("gives an embed a height per width instead of its ratio", () => {
    const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    expect(html("Embed", { url })).toContain("aspect-ratio:16/9");
    const fixed = html("Embed", { url, height: { base: { v: 400, u: "px" } } });
    expect(fixed).toContain("height:400px");
    expect(fixed).not.toContain("aspect-ratio");
    const mixed = html("Embed", { url, height: { base: { v: 0, u: "px" }, lg: { v: 60, u: "vh" } } });
    expect(mixed).toContain("--qb-r-aspect:16/9");
    expect(mixed).toContain("--qb-r-aspect-lg:initial");
    expect(mixed).toContain("--qb-r-height-lg:60vh");
  });

  it("spaces the names of social links", () => {
    expect(html("SocialLinks", { look: "icon-label", items: [{ platform: "instagram", url: "lume", label: "", icon: "" }], tracking: { base: "wide" } })).toContain("--qb-t-tracking:0.025em");
  });
});
