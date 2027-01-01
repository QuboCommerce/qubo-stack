import { breakpointNames } from "@qubo/stylekit";
import type { Capability } from "./context";
import { mergeProps, newNodeId, type BlockDefinition, type BlockRegistry } from "./define";
import {
  completeNode,
  getPath,
  instantiate,
  mapNodes,
  ROOT_NODE_ID,
  schemaRule,
  setPath,
  slotPaths,
  validateDocument,
  walkFields,
  walkNodes,
  type DocumentData,
  type IssueRule,
  type NodeVisit,
  type ValidationIssue,
} from "./document";
import { defaultsOf, f, fillDefaults, isTranslatable, type AnyFieldDef, type Audience, type FieldMap, type SlotContent, type SlotNode } from "./fields";
import { isBare } from "./responsive";
import { pageFields, pageRootSchema } from "./page-fields";

/**
 * Document commands: the one way code changes a document. Site scripts use it
 * today, the AI later. `checkDocument` is the policy behind it, shared with the
 * draft save so a hand edit is held to the same rules.
 */
export type Command =
  /** `parent: null, slot: null` is the page itself. No `index` appends. `props` may carry slot content. */
  | { op: "add"; parent: string | null; slot: string | null; index?: number; type: string; preset?: string; props?: Record<string, unknown>; id?: string }
  /**
   * Deep-merged patch. Lists are replaced whole, and children only change through add, move and
   * remove: a list item keeps the blocks at its position, and one that holds blocks cannot be dropped.
   */
  | { op: "set"; id: string; props: Record<string, unknown> }
  /** Dotted prop paths back to the block's default, e.g. `section.spacingTop` or `items.0.icon`. */
  | { op: "unset"; id: string; paths: string[] }
  /** `index` counts positions once the node has left its old place. */
  | { op: "move"; id: string; parent: string | null; slot: string | null; index: number }
  | { op: "remove"; id: string }
  /** The copy lands right after the original, with fresh ids. */
  | { op: "duplicate"; id: string }
  | { op: "root"; props: Record<string, unknown> };

export type ApplyOptions = {
  /** `merchant` may not touch builder fields or locked sections. Unset means no limit. */
  audience?: Audience;
  /** The site's capabilities; unset skips the check. */
  capabilities?: readonly Capability[];
  /** Dotted prop paths (no list indexes) no command may set or reset. */
  deny?: readonly string[];
};

/**
 * `issues` is empty exactly when the commands were applied. `created` holds one
 * id per `add` and `duplicate`, in command order.
 */
export type ApplyResult = { data: DocumentData; issues: ValidationIssue[]; created: string[] };

export type CheckOptions = {
  audience?: Audience;
  capabilities?: readonly Capability[];
  /**
   * Versions already accepted, newest first. Their issues are not reported again,
   * and the builder values they hold are what a merchant's document may keep.
   */
  previous?: readonly DocumentData[];
};

export type OutlineNode = {
  id: string;
  type: string;
  label: string;
  /** First visible text of the block, tags stripped and shortened. */
  summary: string;
  /** Every slot the block has, empty ones included. */
  children: Record<string, OutlineNode[]>;
};

const rootFields: FieldMap = { title: f.text({ label: "Page title" }), ...pageFields };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (fields: FieldMap, key: string): AnyFieldDef | undefined => (Object.hasOwn(fields, key) ? fields[key] : undefined);
const withoutIndexes = (path: string) => path.replace(/\.\d+(?=\.|$)/g, "");
const isBuilder = (def: AnyFieldDef) => def.meta.audience === "builder";

/** Deep equality where a missing key equals an undefined one (jsonb drops them and reorders keys). */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  if (isObject(a) && isObject(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => sameValue(a[k], b[k]));
  return false;
}

// --------------------------------------------------------------- lookup ---

type ResolvedField = { chain: AnyFieldDef[]; def: AnyFieldDef; fallback: unknown };

/** Field kinds whose stored value is an object with addressable parts. */
const objectKinds = new Set<AnyFieldDef["kind"]>(["responsive", "media", "link", "decor", "breaks", "tune"]);

/** The field a dotted path points at, every field on the way, and the default value there. */
function resolveField(fields: FieldMap, path: string): ResolvedField | null {
  const keys = path.split(".");
  const chain: AnyFieldDef[] = [];
  let scope: FieldMap | null = fields;
  let fallback: unknown = defaultsOf(fields);
  for (let i = 0; i < keys.length; i++) {
    if (!scope) {
      if (!objectKinds.has(chain.at(-1)!.kind)) return null;
      fallback = getPath(fallback, keys[i]!);
      continue;
    }
    const def = own(scope, keys[i]!);
    if (!def) return null;
    chain.push(def);
    fallback = getPath(fallback, keys[i]!);
    scope = def.kind === "group" ? (def.fields as FieldMap) : null;
    if (def.kind === "list" && i + 1 < keys.length) {
      // An item has no default of its own, only its fields do.
      if (!/^\d+$/.test(keys[++i]!) || i + 1 === keys.length) return null;
      scope = def.item as FieldMap;
      fallback = defaultsOf(scope);
    }
  }
  return chain.length ? { chain, def: chain.at(-1)!, fallback } : null;
}

function locate(data: DocumentData, registry: BlockRegistry, id: string): NodeVisit | null {
  let hit: NodeVisit | null = null;
  walkNodes(data, registry, (v) => {
    if (!hit && v.node.props.id === id) hit = v;
  });
  return hit;
}

/** Rewrites one list of nodes: the page, a legacy zone or a slot of `parent`. */
function editContent(data: DocumentData, registry: BlockRegistry, parent: string | null, slot: string | null, edit: (content: SlotContent) => SlotContent): DocumentData {
  if (slot === null) return { ...data, content: edit(data.content) };
  if (data.zones && Object.hasOwn(data.zones, slot)) return { ...data, zones: { ...data.zones, [slot]: edit(data.zones[slot]!) } };
  return mapNodes(data, registry, (node) =>
    node.props.id === parent ? { ...node, props: setPath(node.props, slot, edit((getPath(node.props, slot) as SlotContent | undefined) ?? [])) } : node,
  );
}

const editNode = (data: DocumentData, registry: BlockRegistry, id: string, edit: (props: SlotNode["props"]) => SlotNode["props"]) =>
  mapNodes(data, registry, (node) => (node.props.id === id ? { ...node, props: edit(node.props) } : node));

const insertAt = (content: SlotContent, index: number, node: SlotNode) => [...content.slice(0, index), node, ...content.slice(index)];
const without = (id: string) => (content: SlotContent) => content.filter((n) => n.props.id !== id);

function withFreshIds(node: SlotNode, registry: BlockRegistry): SlotNode {
  const wrapped: DocumentData = { root: {}, content: [node] };
  return mapNodes(wrapped, registry, (n) => ({ ...n, props: { ...n.props, id: newNodeId(n.type) } })).content[0]!;
}

// --------------------------------------------------------------- policy ---

/** Rules that depend on the document alone. */
function staticIssues(data: DocumentData, registry: BlockRegistry, capabilities?: readonly Capability[]): ValidationIssue[] {
  const label = (type: string) => registry.get(type)?.label ?? type;
  const issues = validateDocument(data, registry).map((i) =>
    i.rule === "structure" ? i : { ...i, message: `${label(i.type)}, ${i.path || "props"}: ${i.message}` },
  );
  if (!data || !Array.isArray(data.content)) return issues;

  const root = pageRootSchema.safeParse(data.root?.props ?? {});
  for (const i of root.error?.issues ?? []) {
    issues.push({ nodeId: ROOT_NODE_ID, type: "root", path: i.path.join("."), message: `Page, ${i.path.join(".")}: ${i.message}`, rule: schemaRule(i) });
  }

  const nodes = new Map<string, SlotNode>();
  walkNodes(data, registry, ({ node, parentId, slot, depth }) => {
    const id = node.props?.id ?? null;
    if (id) nodes.set(id, node);
    const def = registry.get(node.type);
    if (!def) return;
    const report = (rule: IssueRule, path: string, message: string) => issues.push({ nodeId: id, type: node.type, path, message, rule });

    const missing = capabilities ? (def.requires ?? []).filter((c) => !capabilities.includes(c)) : [];
    if (missing.length) report("capability", "", `${def.label} needs ${missing.join(" and ")}, which this site does not have switched on`);

    if (depth === 0) {
      if (def.kind !== "section") report("top-level", "", `${def.label} is not a section, so it has to sit inside one`);
      return;
    }
    // Legacy zones ("<id>:<name>") carry no slot definition.
    if (!slot || slot.includes(":")) return;
    const parent = parentId ? nodes.get(parentId) : undefined;
    const slotDef = parent && resolveField(registry.get(parent.type)?.fields ?? {}, slot)?.def;
    if (def.kind === "section") report("nested-section", slot, `${def.label} is a section, so it can only sit at the top level of the page`);
    else if (slotDef?.kind === "slot" && ((slotDef.allow && !slotDef.allow.includes(node.type)) || slotDef.disallow?.includes(node.type))) {
      const only = slotDef.allow ? ` (only ${slotDef.allow.map(label).join(", ")})` : "";
      report("slot", slot, `${def.label} cannot go in "${slot}" of ${label(parent!.type)}${only}`);
    }
  });
  return issues;
}

type BuilderValues = Map<string, unknown[]>;

/** Values of the outermost builder fields, keyed by path without list indexes. */
function builderValues(def: BlockDefinition, props: Record<string, unknown>): BuilderValues {
  const out: BuilderValues = new Map();
  let inside: string | null = null;
  walkFields(def.fields, fillDefaults(def.fields, props), (field, value, path) => {
    if (inside && path.startsWith(`${inside}.`)) return;
    if (!isBuilder(field)) return;
    inside = path;
    const key = withoutIndexes(path);
    out.set(key, [...(out.get(key) ?? []), value]);
  });
  return out;
}

/**
 * A merchant's document may hold builder values, just not new ones: a known node
 * keeps what it had, a new one may carry the block's defaults, a preset's values
 * or those of a block it was copied from.
 */
function audienceIssues(data: DocumentData, registry: BlockRegistry, previous: readonly DocumentData[]): ValidationIssue[] {
  const known = new Map<string, BuilderValues>();
  const byType = new Map<string, unknown[]>();
  const typeKey = (type: string, path: string) => `${type} ${path}`;
  const learn = (type: string, values: BuilderValues) => {
    for (const [path, list] of values) byType.set(typeKey(type, path), [...(byType.get(typeKey(type, path)) ?? []), ...list]);
  };
  for (const def of registry.list()) {
    learn(def.name, builderValues(def, def.defaults));
    for (const preset of def.presets) learn(def.name, builderValues(def, mergeProps(def.fields, def.defaults as Record<string, unknown>, preset.props)));
  }
  for (const doc of previous) {
    walkNodes(doc, registry, ({ node }) => {
      const def = registry.get(node.type);
      if (!def) return;
      const values = builderValues(def, node.props);
      learn(node.type, values);
      const key = typeKey(node.type, node.props.id ?? "");
      if (!known.has(key)) known.set(key, values);
    });
  }

  const issues: ValidationIssue[] = [];
  walkNodes(data, registry, ({ node }) => {
    const def = registry.get(node.type);
    if (!def) return;
    const had = known.get(typeKey(node.type, node.props.id ?? ""));
    for (const [path, values] of builderValues(def, node.props)) {
      const field = path.split(".").reduce<{ fields: FieldMap; def?: AnyFieldDef }>(
        (at, key) => {
          const next = own(at.fields, key);
          return { def: next, fields: next?.kind === "group" ? next.fields : next?.kind === "list" ? next.item : {} };
        },
        { fields: def.fields },
      ).def;
      // A list can gain an item, whose builder fields then start at their default.
      const allowed = had?.has(path) ? [...had.get(path)!, ...(values.length > had.get(path)!.length ? [field?.default] : [])] : (byType.get(typeKey(node.type, path)) ?? [field?.default]);
      if (values.every((v) => allowed.some((a) => sameValue(a, v)))) continue;
      issues.push({
        nodeId: node.props.id ?? null,
        type: node.type,
        path,
        message: `${def.label}, ${field?.meta.label ?? path}: only a site builder can change this`,
        rule: "audience",
      });
    }
  });
  return issues;
}

const issueKey = (i: ValidationIssue) => [i.rule, i.nodeId, i.path, i.message].join("\n");

/** Everything wrong with a document for this audience and site. See `CheckOptions.previous` for stored documents. */
export function checkDocument(data: DocumentData, registry: BlockRegistry, opts: CheckOptions = {}): ValidationIssue[] {
  const previous = opts.previous ?? [];
  let issues = staticIssues(data, registry, opts.capabilities);
  if (issues.length && previous.length) {
    const accepted = new Set(previous.flatMap((doc) => staticIssues(doc, registry, opts.capabilities)).map(issueKey));
    issues = issues.filter((i) => !accepted.has(issueKey(i)));
  }
  if (opts.audience === "merchant" && Array.isArray(data?.content)) issues.push(...audienceIssues(data, registry, previous));
  return issues;
}

// ------------------------------------------------------------- commands ---

type Report = (rule: IssueRule, path: string, message: string) => void;

/** True when writing `value` at `path` would write a denied path. */
function writesDenied(deny: readonly string[], path: string, value: unknown) {
  return deny.some((d) => {
    if (d === path) return true;
    if (!d.startsWith(`${path}.`)) return false;
    return value === null || typeof value !== "object" || getPath(value, d.slice(path.length + 1)) !== undefined;
  });
}

/** Checks what a patch touches; whether the values are valid is left to the document check. */
function checkPatch(fields: FieldMap, patch: Record<string, unknown>, ctx: ApplyOptions & { registry: BlockRegistry; slots: boolean; report: Report }, at = "", denyAt = "") {
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const path = at ? `${at}.${key}` : key;
    const denyPath = denyAt ? `${denyAt}.${key}` : key;
    const def = own(fields, key);
    // A bare value writes every width, so it also writes a denied one.
    const everyWidth = def?.kind === "responsive" && isBare(value);
    if (writesDenied(ctx.deny ?? [], denyPath, everyWidth ? null : value)) ctx.report("deny", path, `"${path}" cannot be changed here`);
    else if (!def) ctx.report("command", path, `Unknown field "${path}"`);
    else if (isBuilder(def) && ctx.audience === "merchant") ctx.report("audience", path, `${def.meta.label}: only a site builder can change this`);
    else if (def.kind === "group" && isObject(value)) checkPatch(def.fields, value, ctx, path, denyPath);
    else if (def.kind === "responsive" && isObject(value)) {
      const steps = everyWidth ? { [path]: value } : Object.fromEntries(Object.entries(value).map(([bp, step]) => [`${path}.${bp}`, step]));
      for (const [at, step] of Object.entries(steps)) {
        if (!everyWidth && !breakpointNames.some((bp) => at === `${path}.${bp}`)) ctx.report("command", at, `Unknown width "${at}"; use ${breakpointNames.join(", ")}`);
        else if (def.inner.kind === "group" && isObject(step)) checkPatch(def.inner.fields, step, { ...ctx, deny: [] }, at);
      }
    } else if (def.kind === "list" && Array.isArray(value)) {
      value.forEach((item, i) => isObject(item) && checkPatch(def.item, item, ctx, `${path}.${i}`, denyPath));
    } else if (def.kind === "slot") {
      if (!ctx.slots) ctx.report("command", path, `"${path}" holds blocks; use add, move and remove to change them`);
      else if (Array.isArray(value)) value.forEach((child, i) => checkChild(child, ctx, `${path}.${i}`));
    }
  }
}

/** What a stored node may hold; `readOnly` is Puck's. */
const nodeKeys = new Set(["type", "props", "readOnly"]);

function checkChild(child: unknown, ctx: Parameters<typeof checkPatch>[2], path: string) {
  if (!isObject(child) || typeof child.type !== "string" || !isObject(child.props)) {
    ctx.report("command", path, `"${path}" is not a block; expected { type, props }`);
    return;
  }
  const def = ctx.registry.get(child.type);
  if (!def) {
    ctx.report("structure", path, `Unknown block type "${child.type}"`);
    return;
  }
  for (const key of Object.keys(child)) {
    if (!nodeKeys.has(key)) ctx.report("command", `${path}.${key}`, `"${key}" is not part of a block; expected { type, props }, with its id and the blocks inside it in props`);
  }
  const { id, _v, ...props } = child.props;
  if (id !== undefined && !isNodeId(id)) ctx.report("command", `${path}.id`, badId(id));
  checkPatch(def.fields, props, ctx, path);
}

/** Translations address text as `<id>.<path>`, and "root" is the page. */
const isNodeId = (id: unknown) => typeof id === "string" && /^[\w-]+$/.test(id) && id !== ROOT_NODE_ID;
const badId = (id: unknown) => `"${String(id)}" cannot be a node id; use letters, digits, "-" and "_"`;

/** Runs one command. Reports through `report` and returns the input when it cannot. */
function run(data: DocumentData, registry: BlockRegistry, command: Command, opts: ApplyOptions, report: Report): { data: DocumentData; created?: string } {
  const stay = { data };
  let failed = false;
  const fail: Report = (rule, path, message) => {
    failed = true;
    report(rule, path, message);
  };
  const patchContext = (slots: boolean) => ({ ...opts, registry, slots, report: fail });

  const target = (parent: string | null, slot: string | null, index: number | undefined, within: DocumentData): number | null => {
    let size = within.content.length;
    if (parent !== null || slot !== null) {
      const hit = parent === null ? null : locate(within, registry, parent);
      if (!hit) {
        fail("command", "parent", parent === null ? "A slot needs a parent" : `There is no block "${parent}" to put this in`);
        return null;
      }
      const slots = slotPaths(registry.get(hit.node.type)?.fields ?? {}, hit.node.props).map((s) => s.path);
      if (slot === null || !slots.includes(slot)) {
        fail("command", "slot", `${hit.node.type} has no slot "${slot ?? ""}"${slots.length ? `; it has ${slots.join(", ")}` : ""}`);
        return null;
      }
      size = (getPath(hit.node.props, slot) as SlotContent).length;
    }
    const at = index ?? size;
    if (Number.isInteger(at) && at >= 0 && at <= size) return at;
    fail("command", "index", `Index ${at} is outside 0 to ${size}`);
    return null;
  };

  if (command.op === "root") {
    if (!isObject(command.props)) fail("command", "props", "Page settings must be an object");
    else checkPatch(rootFields, command.props, patchContext(false));
    return failed ? stay : { data: { ...data, root: { ...data.root, props: mergeProps(rootFields, data.root?.props ?? {}, command.props) } } };
  }

  if (command.op === "add") {
    const def = registry.get(command.type);
    if (!def) {
      fail("structure", "type", `Unknown block type "${command.type}"`);
      return stay;
    }
    if (command.preset && !def.presets.some((p) => p.id === command.preset)) fail("command", "preset", `${def.label} has no preset "${command.preset}"`);
    if (command.id !== undefined && !isNodeId(command.id)) fail("command", "id", badId(command.id));
    if (command.props !== undefined && !isObject(command.props)) fail("command", "props", "Props must be an object");
    else checkPatch(def.fields, command.props ?? {}, patchContext(true));
    const index = target(command.parent, command.slot, command.index, data);
    if (failed || index === null) return stay;
    const made = instantiate(registry, command.type, { preset: command.preset, props: structuredClone(command.props) });
    const id = command.id ?? made.props.id!;
    const node = { ...made, props: { ...made.props, id } };
    return { data: editContent(data, registry, command.parent, command.slot, (c) => insertAt(c, index, node)), created: id };
  }

  const hit = locate(data, registry, command.id);
  if (!hit) {
    fail("command", "id", `There is no block "${command.id}"`);
    return stay;
  }
  const { node, parentId, slot } = hit;
  const fields = registry.get(node.type)?.fields ?? {};
  // A list that gains an item also gains the default content of the item's slots.
  const completed = (props: Record<string, unknown>) =>
    slotPaths(fields, props).reduce((acc, s) => setPath(acc, s.path, s.content.map((n) => (n.props.id ? n : completeNode(n, registry)))), props);

  if (command.op === "set") {
    if (!isObject(command.props)) {
      fail("command", "props", "Props must be an object");
      return stay;
    }
    checkPatch(fields, command.props, patchContext(false));
    let patch = structuredClone(command.props);
    for (const s of slotPaths(fields, node.props)) {
      const list = s.path.split(/\.\d+\./)[0]!;
      const item = s.path.split(".").slice(0, -1).join(".");
      if (list === s.path || getPath(patch, list) === undefined) continue;
      if (isObject(getPath(patch, item))) patch = setPath(patch, s.path, s.content);
      else if (s.content.length) fail("command", item, `"${item}" holds blocks and would be dropped; move or remove them first`);
    }
    return failed ? stay : { data: editNode(data, registry, command.id, (props) => completed(fillDefaults(fields, mergeProps(fields, props, patch)))) };
  }

  if (command.op === "unset") {
    let props = node.props;
    for (const path of command.paths) {
      const field = resolveField(fields, path);
      const bare = withoutIndexes(path);
      const parentPath = path.split(".").slice(0, -1).join(".");
      if ((opts.deny ?? []).some((d) => d === bare || d.startsWith(`${bare}.`) || bare.startsWith(`${d}.`))) fail("deny", path, `"${path}" cannot be changed here`);
      else if (!field) fail("command", path, `Unknown field "${path}"`);
      else if (opts.audience === "merchant" && field.chain.some(isBuilder)) fail("audience", path, `${field.def.meta.label}: only a site builder can change this`);
      else if (field.def.kind === "slot") fail("command", path, `"${path}" holds blocks; use remove to take them out`);
      else if (slotPaths(fields, props).some((s) => s.content.length && s.path.startsWith(`${path}.`))) fail("command", path, `"${path}" holds blocks that a reset would drop; move or remove them first`);
      else if (parentPath && !isObject(getPath(props, parentPath))) fail("command", path, `There is nothing at "${path}" to reset`);
      else props = setPath(props, path, structuredClone(field.fallback));
    }
    return failed ? stay : { data: editNode(data, registry, command.id, () => completed(props)) };
  }

  if (opts.audience === "merchant" && getPath(node.props, "section.locked") === true) {
    fail("audience", "section.locked", "This section is locked; only a site builder can move, copy or delete it");
    return stay;
  }

  const removed = () => editContent(data, registry, parentId, slot, without(command.id));
  if (command.op === "remove") return { data: removed() };

  if (command.op === "duplicate") {
    const copy = withFreshIds(structuredClone(node), registry);
    return {
      data: editContent(data, registry, parentId, slot, (c) => insertAt(c, c.findIndex((n) => n.props.id === command.id) + 1, copy)),
      created: copy.props.id!,
    };
  }

  if (command.op === "move") {
    if (command.parent && locate({ root: {}, content: [node] }, registry, command.parent)) {
      fail("command", "parent", "A block cannot move inside itself");
      return stay;
    }
    const rest = removed();
    const index = target(command.parent, command.slot, command.index, rest);
    return index === null ? stay : { data: editContent(rest, registry, command.parent, command.slot, (c) => insertAt(c, index, node)) };
  }

  fail("command", "op", `Unknown command "${String((command as { op?: unknown }).op)}"`);
  return stay;
}

/**
 * Applies commands in order, all or nothing: any issue returns the original data
 * with the reasons. The rules are checked once at the end, so a batch may pass
 * through a state it would not be allowed to stop in. Problems the document
 * already had do not block commands that leave them as they were.
 */
export function apply(data: DocumentData, registry: BlockRegistry, commands: readonly Command[], opts: ApplyOptions = {}): ApplyResult {
  const refuse = (issues: ValidationIssue[]): ApplyResult => ({ data, issues, created: [] });
  const broken = validateDocument(data, registry).filter((i) => i.rule === "structure");
  if (broken.length) return refuse(broken);

  let next = data;
  const created: string[] = [];
  for (const [index, command] of commands.entries()) {
    const issues: ValidationIssue[] = [];
    const nodeId = "id" in command ? (command.id ?? null) : command.op === "root" ? ROOT_NODE_ID : null;
    const type = command.op === "add" ? command.type : command.op === "root" ? "root" : (nodeId && locate(next, registry, nodeId)?.node.type) || "";
    const res = run(next, registry, command, opts, (rule, path, message) => issues.push({ nodeId, type, path, message, rule, command: index }));
    if (issues.length) return refuse(issues);
    next = res.data;
    if (res.created) created.push(res.created);
  }
  const issues = checkDocument(next, registry, { audience: opts.audience, capabilities: opts.capabilities, previous: [data] });
  return issues.length ? refuse(issues) : { data: next, issues, created };
}

// -------------------------------------------------------------- outline ---

const SUMMARY_LENGTH = 80;

function summaryOf(def: BlockDefinition, props: Record<string, unknown>): string {
  let text = "";
  walkFields(def.fields, props, (field, value) => {
    if (text || !isTranslatable(field) || typeof value !== "string") return;
    text = (field.kind === "richtext" ? value.replace(/<[^>]*>/g, " ") : value).replace(/\s+/g, " ").trim();
  });
  return text.length > SUMMARY_LENGTH ? `${text.slice(0, SUMMARY_LENGTH - 1).trimEnd()}…` : text;
}

/** The document as a short tree: enough to pick a node id for a command. */
export function outline(data: DocumentData, registry: BlockRegistry): OutlineNode[] {
  const list = (content: SlotContent): OutlineNode[] =>
    (content ?? []).map((node) => {
      const def = registry.get(node.type);
      return {
        id: node.props.id ?? "",
        type: node.type,
        label: def?.label ?? node.type,
        summary: def ? summaryOf(def, node.props) : "",
        children: def ? Object.fromEntries(slotPaths(def.fields, node.props).map((s) => [s.path, list(s.content)])) : {},
      };
    });
  return list(data.content);
}
