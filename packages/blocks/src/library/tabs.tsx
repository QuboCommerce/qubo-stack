import { defineBlock, f, nodeRoot, stepVars, type SlotNode } from "../core";
import { documentWords } from "./document-words";
import { IconGlyph } from "./icons";

const text = (body: string): SlotNode => ({ type: "Text", props: { body } });

/** Panel ids double as the `#anchor` that opens the tab, so each is used once per block. */
const panelIds = (anchors: string[], id: string) =>
  anchors.map((anchor, i) => (anchor && anchors.indexOf(anchor) === i ? anchor : `${id}-${i + 1}`));

/**
 * Stacked panels with a heading each in the HTML; `runtime/tabs.ts` turns them
 * into tabs. The bar and the headings swap in CSS, so nothing is lost without
 * JavaScript and nothing jumps with it.
 */
export const Tabs = defineBlock({
  name: "Tabs",
  kind: "layout",
  label: "Tabs",
  description: "Switches between panels of content with a row of tabs. Each panel holds any blocks and can have its own link anchor.",
  category: "layout",
  icon: "panels-top-left",
  keywords: ["legal", "terms", "privacy", "switcher", "panels"],
  fields: {
    tabs: f.list(
      {
        label: f.text({ label: "Label", default: "Tab", maxLength: 60, inline: false }),
        shortLabel: f.text({ label: "Short label for phones", maxLength: 30, inline: false }),
        icon: f.icon({ label: "Icon" }),
        anchor: f.anchorId({ label: "Anchor", description: "Opens this tab from a link, for example #privacy." }),
        content: f.slot({ label: "Content", default: [text("<p>Tab content.</p>")] }),
      },
      {
        label: "Tabs",
        min: 2,
        max: 12,
        summary: "label",
        itemLabel: "Tab",
        default: [
          { label: "First tab", anchor: "", content: [text("<p>Content of the first tab.</p>")] },
          { label: "Second tab", anchor: "", content: [text("<p>Content of the second tab.</p>")] },
        ],
      },
    ),
    style: f.select(["pills", "underline", "segmented", "tiles"], { label: "Style", default: "underline", group: "style" }),
    columns: f.responsive(f.number({ label: "Tiles per row", min: 1, max: 6 }), { label: "Tiles per row", description: "Only for the tiles style.", group: "layout", default: { base: 2, md: 3, lg: 3 } }),
    align: f.select(["start", "center", "end"], { label: "Tab alignment", default: "start", group: "layout" }),
    mobile: f.select(
      [
        { value: "scroll", label: "Scrolling row" },
        { value: "select", label: "Dropdown" },
      ],
      { label: "On phones", default: "scroll", group: "layout" },
    ),
  },
  render: ({ tabs, style, columns, align, mobile }, ctx) => {
    const id = ctx.id || "tabs";
    const ids = panelIds(tabs.map((t) => t.anchor), id);
    const name = documentWords(ctx.metadata).tabs;
    const label = (i: number) => tabs[i]!.label || String(i + 1);
    return (
      <div {...nodeRoot(ctx)} className="qb-tabs" data-style={style} data-align={align} data-mobile={mobile}>
        <div className="qb-tabs-bar">
          <div role="tablist" aria-label={name} style={style === "tiles" ? stepVars("cols", columns) : undefined}>
            {tabs.map(({ icon, shortLabel }, i) => (
              <button key={i} type="button" role="tab" id={`${id}-tab-${i + 1}`} aria-controls={ids[i]} aria-selected={i === 0}>
                {icon ? <IconGlyph name={icon} size="1.5em" /> : null}
                {shortLabel ? (
                  <>
                    <span className="qb-tabs-short">{shortLabel}</span>
                    <span className="qb-tabs-full">{label(i)}</span>
                  </>
                ) : (
                  label(i)
                )}
              </button>
            ))}
          </div>
          {mobile === "select" ? (
            <select className="qb-input" aria-label={name} defaultValue="0">
              {tabs.map((_, i) => (
                <option key={i} value={i}>
                  {label(i)}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        {tabs.map(({ content: Content, anchor }, i) => (
          <div key={i} className="qb-tabs-panel" role="tabpanel" id={ids[i]} aria-labelledby={`${id}-tab-${i + 1}`} data-anchor={anchor && ids[i] === anchor ? "" : undefined}>
            <h2 className="qb-tabs-title qb-heading qb-font-heading">{label(i)}</h2>
            <Content className="qb-stack" style={{ flexDirection: "column", gap: "var(--qb-gap-sm)" }} />
          </div>
        ))}
      </div>
    );
  },
});

export const tabsBlocks = [Tabs];
