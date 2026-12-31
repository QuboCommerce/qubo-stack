import { createElement, type ReactNode } from "react";
import type { BlockRegistry } from "./define";
import { walkNodes, type DocumentData } from "./document";
import { isTuned, sanitizeCss, tuneCss, tuneValueSchema } from "./tune";

export type NodeCssProblem = { nodeId: string | null; type: string; message: string };

/** Ids go into a selector inside a `<style>` element, so anything that could leave either is refused. */
const safeId = /^[\w.:-]+$/;

/**
 * The stylesheet of a document's tuned nodes: fine-tune rules, then each CSS box
 * wrapped in its node's selector (native nesting). Values are checked again here,
 * so a bad one stored by an older version is dropped instead of printed.
 */
export function nodeCss(data: DocumentData, registry: BlockRegistry, report: (problem: NodeCssProblem) => void = () => {}): string {
  const out: string[] = [];
  if (!Array.isArray(data?.content)) return "";
  walkNodes(data, registry, ({ node }) => {
    const { tune, css, id } = node.props ?? {};
    const hasCss = typeof css === "string" && css.trim() !== "";
    if (!isTuned(tune) && !hasCss) return;
    if (typeof id !== "string" || !safeId.test(id)) {
      report({ nodeId: typeof id === "string" ? id : null, type: node.type, message: id ? "Node id cannot be used in a selector" : "Node has no id; its fine-tune and CSS are skipped" });
      return;
    }
    const selector = `[data-qb-node="${id}"]`;
    if (isTuned(tune)) {
      const parsed = tuneValueSchema.safeParse(tune);
      if (parsed.success) out.push(tuneCss(selector, parsed.data));
      else report({ nodeId: id, type: node.type, message: `Fine-tune dropped: ${parsed.error.issues[0]?.message ?? "invalid"}` });
    }
    if (hasCss) {
      const check = sanitizeCss(css);
      if (check.ok) out.push(`${selector} { ${check.css} }`);
      else report({ nodeId: id, type: node.type, message: `Custom CSS dropped: ${check.message}` });
    }
  });
  return out.filter(Boolean).join("\n");
}

/** One `<style data-qb-nodes>` for a document; nothing at all when no node is tuned. */
export function NodeStyles({ data, registry, name }: { data: DocumentData | null | undefined; registry: BlockRegistry; name?: string }): ReactNode {
  if (!data) return null;
  const css = nodeCss(data, registry, (p) => console.warn(`[qubo] node styles: ${p.type} ${p.nodeId ?? "(no id)"}: ${p.message}`));
  return css ? createElement("style", { "data-qb-nodes": name ?? "", dangerouslySetInnerHTML: { __html: css } }) : null;
}
