import { newNodeId, registry, setPath, slotPaths, type Command } from "@qubo/blocks";

/**
 * Page builder for site scripts: describe a page as nested blocks, get the
 * `add` commands that build it.
 *
 *   applyCommands(scope, { id, baseVersion, label, commands: addCommands([
 *     section("Section", { align: "left" }, [
 *       block("Heading", { text: "Hello" }),
 *       block("Columns", {}, { left: [block("Text", { body })], right: [block("Image", { image })] }),
 *     ]),
 *   ]) });
 *
 * Props merge over the block's defaults. A bare value for a responsive prop means
 * every width. A `{ base, md }` object merges with the default, so it must say
 * what `lg` is when the default has one.
 */
export type Block = {
  id: string;
  type: string;
  preset?: string;
  props: Record<string, unknown>;
  children: Record<string, Block[]>;
};

export type BlockOptions = {
  /** Give a fixed id to keep translations attached when the script runs again. */
  id?: string;
  preset?: string;
};

const definition = (type: string) => {
  const def = registry.get(type);
  if (!def) throw new Error(`Unknown block type "${type}"`);
  return def;
};

/** `children` is a list for a block with one slot, or lists by slot name. A slot left out keeps its default content. */
export function block(type: string, props: Record<string, unknown> = {}, children?: Block[] | Record<string, Block[]>, opts: BlockOptions = {}): Block {
  const def = definition(type);
  let bySlot: Record<string, Block[]> = {};
  if (Array.isArray(children)) {
    const slots = slotPaths(def.fields, { ...def.defaults, ...props }).map((s) => s.path);
    if (slots.length !== 1) throw new Error(`${type} has ${slots.length ? `the slots ${slots.join(", ")}; pass { ${slots[0]}: [...] }` : "no slot for children"}`);
    bySlot = { [slots[0]!]: children };
  } else if (children) bySlot = children;
  return { id: opts.id ?? newNodeId(type), type, props, children: bySlot, ...(opts.preset ? { preset: opts.preset } : {}) };
}

/** A block for the top level of the page. */
export function section(type: string, props?: Record<string, unknown>, children?: Block[] | Record<string, Block[]>, opts?: BlockOptions): Block {
  if (definition(type).kind !== "section") throw new Error(`${type} is not a section`);
  return block(type, props, children, opts);
}

/** Commands that append the sections to a page, parents before children. */
export function addCommands(sections: Block[]): Command[] {
  const out: Command[] = [];
  const add = (b: Block, parent: string | null, slot: string | null) => {
    // Emptied first, or the children would land after the slot's default content.
    const props = Object.keys(b.children).reduce((acc, path) => setPath(acc, path, []), b.props);
    out.push({ op: "add", parent, slot, type: b.type, id: b.id, props, ...(b.preset ? { preset: b.preset } : {}) });
    for (const [path, list] of Object.entries(b.children)) for (const child of list) add(child, b.id, path);
  };
  for (const s of sections) add(s, null, null);
  return out;
}

/** Commands that take every section off a page, for scripts that rebuild it from scratch. */
export const clearCommands = (data: { content: { props: { id?: string } }[] }): Command[] => data.content.map((n) => ({ op: "remove", id: n.props.id! }));
