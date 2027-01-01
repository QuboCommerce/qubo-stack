import { baseCss, hmFroidTheme, type Theme } from "@qubo/stylekit";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { instantiate, registry, type RenderMetadata } from "../index";
import { sampleImages } from "../fixtures";
import { QuboRender } from "../render";

const html = (type: string, props: Record<string, unknown>, metadata: RenderMetadata = { theme: hmFroidTheme }) =>
  // The block sheet names the classes too, so only the markup counts.
  renderToString(<QuboRender registry={registry} metadata={metadata} data={{ root: { props: {} }, content: [instantiate(registry, type, { props })] }} />).replace(/<style[\s\S]*?<\/style>/g, "");
const image = { url: sampleImages[0], alt: "" };
const text = (t: string, entrance?: string) => instantiate(registry, "Stack", { props: { entrance, items: [instantiate(registry, "Heading", { props: { text: t } })] } });

describe("element entrances", () => {
  it("adds nothing until one is chosen", () => {
    for (const type of ["Stack", "Container", "Grid", "Columns"]) expect(html(type, {})).not.toContain("qb-enter");
    expect(html("Image", { image })).not.toContain("qb-enter");
  });

  it("goes on the element with its own delay", () => {
    for (const type of ["Stack", "Container"]) {
      const out = html(type, { entrance: "rise", entranceDelay: 200 });
      expect(out).toMatch(/class="qb-(stack|box)[^"]* qb-enter"/);
      expect(out).toContain("--qb-enter-name:qb-rise;--qb-enter-time:800ms;--qb-enter-delay:200ms");
    }
  });

  it("gives each column its own", () => {
    const out = html("Columns", { leftEntrance: { entrance: "slide-start", entranceDelay: 0 }, rightEntrance: { entrance: "slide-end", entranceDelay: 150 } });
    expect(out).toMatch(/qb-column qb-enter[^>]*qb-slide-start[^>]*delay:0ms/);
    expect(out).toMatch(/qb-column qb-enter[^>]*qb-slide-end[^>]*delay:150ms/);
  });

  it("lets a grid item opt out of the grid's entrance", () => {
    const out = html("Grid", { itemEntrance: { entrance: "fade", entranceDelay: 0 }, items: [text("One"), text("Two", "none")] });
    expect(out).toContain("qb-enter-items");
    expect(out.match(/qb-enter-none/g)).toHaveLength(1);
  });

  it("replaces an image's scroll reveal", () => {
    expect(html("Image", { image, reveal: "wipe" })).toContain('data-reveal="wipe"');
    const out = html("Image", { image, reveal: "wipe", entrance: "scale" });
    expect(out).toContain("qb-figure qb-enter");
    expect(out).not.toContain("data-reveal");
  });

  it("stays out when the theme has no motion", () => {
    const theme = { ...hmFroidTheme, motion: { ...hmFroidTheme.motion, profile: "none" } } as Theme;
    expect(html("Stack", { entrance: "rise" }, { theme })).not.toContain("qb-enter");
  });

  it("names a keyframe the stylesheet has for every choice", () => {
    const field = registry.get("Stack")!.fields.entrance as unknown as { options: { value: string }[] };
    for (const { value } of field.options) if (value !== "inherit" && value !== "none") expect(baseCss).toContain(`@keyframes qb-${value} `);
  });
});
