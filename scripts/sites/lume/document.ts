import { apply, registry, type Capability, type DocumentData } from "@qubo/blocks";
import { addCommands, type Block } from "../lib/build";

/** What the site is allowed to use; blocks are checked against it. */
export const CAPABILITIES = ["booking", "blog", "leads"] as const satisfies readonly Capability[];

/** Ids that depend only on the place in the document, so a rerun writes the same document. */
function stamp(blocks: Block[], prefix: string): Block[] {
  return blocks.map((b, i) => {
    const id = `${prefix}-${i + 1}`;
    return { ...b, id, children: Object.fromEntries(Object.entries(b.children).map(([slot, list]) => [slot, stamp(list, `${id}-${slot.replaceAll(".", "-")}`)])) };
  });
}

/** A complete document from builder blocks. `name` prefixes the block ids and must stay the same between runs. */
export function toDocument(name: string, sections: Block[], root: Record<string, unknown> = {}): DocumentData {
  const { data, issues } = apply({ root: { props: root }, content: [] }, registry, addCommands(stamp(sections, name)), { audience: "builder", capabilities: CAPABILITIES });
  if (issues.length) throw new Error(`${name}: ${JSON.stringify(issues, null, 2)}`);
  return data;
}
