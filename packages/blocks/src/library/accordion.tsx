import type { ReactNode } from "react";
import { defineBlock, f, nodeRoot, withRichtextLinks, type BlockContext } from "../core";
import { IconGlyph } from "./icons";
import { cx, Empty, Richtext } from "./shared";

/**
 * Questions that open and close, used by the Accordion block and the FAQ
 * section. Native `<details>`: items sharing a `name` close each other. The
 * Studio canvas shows every answer open so each one can be edited in place.
 */
export function AccordionItems({ items, openFirst, allowMultiple, marker = "plus", className, ctx }: {
  items: { title: ReactNode; content: ReactNode }[];
  openFirst: boolean;
  allowMultiple: boolean;
  marker?: "plus" | "chevron" | "none";
  /** Extra class per item and marker, kept for site CSS written against the FAQ section. */
  className?: { item: string; marker: string };
  ctx: BlockContext;
}) {
  return items.map((it, i) => (
    <details
      key={i}
      className={cx("qb-accordion-item", className?.item)}
      open={ctx.isEditing || (openFirst && i === 0) ? true : undefined}
      name={allowMultiple || ctx.isEditing ? undefined : ctx.id || "accordion"}
    >
      <summary onClick={ctx.isEditing ? (e) => e.preventDefault() : undefined}>
        <span>{it.title}</span>
        {marker === "none" ? null : <IconGlyph name={marker === "chevron" ? "chevron-down" : "plus"} size="1.1em" className={cx("qb-accordion-marker", marker === "chevron" && "qb-accordion-chevron", className?.marker)} />}
      </summary>
      {it.content}
    </details>
  ));
}

export const Accordion = defineBlock({
  name: "Accordion",
  label: "Accordion",
  description: "List of titles that open and close to show rich text. Works inside any section or column, without JavaScript.",
  category: "elements",
  icon: "chevrons-up-down",
  keywords: ["collapse", "collapsible", "questions", "details", "toggle"],
  fields: {
    items: f.list(
      {
        title: f.text({ label: "Title", default: "A title that opens" }),
        content: f.richtext({ label: "Text", default: "<p>The text shown when it is open.</p>" }),
      },
      { label: "Items", summary: "title", itemLabel: "Item", default: [{}, {}, {}] },
    ),
    openFirst: f.toggle({ label: "Open the first item", group: "layout" }),
    allowMultiple: f.toggle({ label: "Several open at once", description: "When off, opening an item closes the others.", group: "layout" }),
    divider: f.select(
      [
        { value: "lines", label: "Lines" },
        { value: "boxes", label: "Boxes" },
        { value: "none", label: "None" },
      ],
      { label: "Between items", default: "lines", group: "style" },
    ),
    marker: f.select(
      [
        { value: "plus", label: "Plus" },
        { value: "chevron", label: "Arrow" },
        { value: "none", label: "None" },
      ],
      { label: "Open and close sign", default: "plus", group: "style" },
    ),
  },
  render: ({ items, openFirst, allowMultiple, divider, marker }, ctx) => {
    if (!items.length) return <Empty label="Add an item" ctx={ctx} root={nodeRoot(ctx)} />;
    return (
      <div {...nodeRoot(ctx)} className="qb-accordion" data-divider={divider}>
        <AccordionItems
          items={items.map((it) => ({ title: it.title, content: <Richtext value={ctx.isEditing ? it.content : withRichtextLinks(it.content, ctx.metadata)} /> }))}
          openFirst={openFirst}
          allowMultiple={allowMultiple}
          marker={marker}
          ctx={ctx}
        />
      </div>
    );
  },
});

export const accordionBlocks = [Accordion];
