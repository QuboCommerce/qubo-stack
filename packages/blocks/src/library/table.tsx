import { defineBlock, f, nodeRoot, textOf } from "../core";
import { Empty } from "./shared";

const cells = (...texts: string[]) => ({ cells: texts.map((text) => ({ text })) });

/**
 * Rows follow the columns: extra cells are left out and missing ones stay
 * empty. Roles are written out because the phone cards change `display`,
 * which would otherwise take the table away from screen readers.
 */
export const Table = defineBlock({
  name: "Table",
  label: "Table",
  description: "Rows and columns of text: prices, opening hours, cookie lists, specifications. Scrolls sideways or becomes cards on phones.",
  category: "elements",
  icon: "table",
  keywords: ["columns", "rows", "prices", "hours", "cookies", "specifications", "grid"],
  fields: {
    caption: f.text({ label: "Caption", placeholder: "What the table is about" }),
    columns: f.list(
      {
        label: f.text({ label: "Heading", default: "Column" }),
        align: f.select(["start", "center", "end"], { label: "Alignment", default: "start" }),
      },
      { label: "Columns", summary: "label", itemLabel: "Column", min: 1, max: 8, default: [{ label: "Name" }, { label: "Details" }, { label: "Price", align: "end" }] },
    ),
    rows: f.list(
      {
        cells: f.list({ text: f.text({ label: "Text", multiline: true }) }, { label: "Cells", summary: "text", itemLabel: "Cell", max: 8, default: [{ text: "Text" }, { text: "Text" }, { text: "Text" }] }),
      },
      { label: "Rows", itemLabel: "Row", max: 100, default: [cells("First", "What it is", "€ 10"), cells("Second", "What it is", "€ 20"), cells("Third", "What it is", "€ 30")] },
    ),
    header: f.select([{ value: "row", label: "Top row" }, { value: "none", label: "None" }], { label: "Headings", default: "row", group: "layout" }),
    rowHeader: f.toggle({ label: "First column names the row", group: "layout" }),
    responsive: f.select(
      [
        { value: "scroll", label: "Scroll sideways" },
        { value: "stack", label: "A card per row" },
      ],
      { label: "On phones", default: "scroll", group: "layout" },
    ),
    borders: f.select(
      [
        { value: "rows", label: "Between rows" },
        { value: "grid", label: "Around every cell" },
        { value: "none", label: "None" },
      ],
      { label: "Lines", default: "rows", group: "style" },
    ),
    stripe: f.toggle({ label: "Tint every other row", group: "style" }),
  },
  render: ({ caption, columns, rows, header, rowHeader, responsive, borders, stripe }, ctx) => {
    if (!rows.length) return <Empty label="Add a row" ctx={ctx} root={nodeRoot(ctx)} />;
    const captionText = textOf(caption);
    return (
      <div {...nodeRoot(ctx)} className="qb-table" data-responsive={responsive} data-borders={borders} data-stripe={stripe || undefined}>
        {/* Focusable, so the keyboard can scroll it. */}
        <div className="qb-table-scroll" tabIndex={responsive === "scroll" && !ctx.isEditing ? 0 : undefined} role={captionText ? "region" : undefined} aria-label={captionText || undefined}>
          <table role="table">
            {captionText || ctx.isEditing ? <caption>{caption}</caption> : null}
            {header === "row" ? (
              <thead role="rowgroup">
                <tr role="row">
                  {columns.map((column, i) => (
                    <th key={i} role="columnheader" scope="col" data-align={column.align}>
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody role="rowgroup">
              {rows.map((row, r) => (
                <tr key={r} role="row">
                  {columns.map((column, i) => {
                    const named = rowHeader && i === 0;
                    const Cell = named ? "th" : "td";
                    return (
                      <Cell key={i} role={named ? "rowheader" : "cell"} scope={named ? "row" : undefined} data-align={column.align} data-label={header === "row" && !named ? textOf(column.label) || undefined : undefined}>
                        {row.cells[i]?.text}
                      </Cell>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  },
});

export const tableBlocks = [Table];
