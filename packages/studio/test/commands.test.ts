import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { instantiate, registry, type DocumentData } from "@qubo/blocks";
import { db } from "@qubo/db/client";
import { organization, site, user } from "@qubo/db/schema";
import { eq } from "drizzle-orm";
import {
  ConflictError,
  ValidationError,
  applyCommands,
  createDocument,
  getDocument,
  getRevision,
  listRevisions,
  restoreRevision,
  saveDraft,
  type Scope,
} from "../src";

const tag = `c${Date.now().toString(36)}`;
const userId = `studio-test-${tag}`;
let orgId = "";
let scope: Scope;
let merchant: Scope;

beforeAll(async () => {
  await db.insert(user).values({ id: userId, name: "Commands Test", email: `${tag}@studio.test` });
  const [org] = await db.insert(organization).values({ name: "Commands test", slug: `studio-${tag}` }).returning();
  orgId = org!.id;
  const [s] = await db.insert(site).values({ organizationId: orgId, name: "C", slug: tag, ownerId: userId, locale: "en" }).returning();
  scope = { siteId: s!.id, userId };
  merchant = { ...scope, audience: "merchant" };
});

afterAll(async () => {
  if (orgId) await db.delete(organization).where(eq(organization.id, orgId));
  await db.delete(user).where(eq(user.id, userId));
});

const heading = (text: string) => ({ ...instantiate(registry, "Heading"), props: { ...instantiate(registry, "Heading").props, text } });
const page = (section: Record<string, unknown> = {}, children = [heading("Hello")]): DocumentData => {
  const node = instantiate(registry, "Section");
  return {
    root: { props: { title: "Test" } },
    content: [{ ...node, props: { ...node.props, content: children, section: { ...(node.props.section as object), ...section } } }],
  };
};

/** A page whose draft is `data`, at version 2. */
async function draftOf(data: DocumentData) {
  const doc = await createDocument(scope, { kind: "page" });
  const saved = await saveDraft(scope, { id: doc.id, data, baseVersion: doc.draftVersion });
  return { id: doc.id, version: saved.version };
}

describe("applyCommands", () => {
  it("saves the draft and checkpoints the result under its label", async () => {
    const data = page();
    const { id, version } = await draftOf(data);
    const before = await listRevisions(scope, id);
    const res = await applyCommands(scope, {
      id,
      baseVersion: version,
      label: "Add a text",
      commands: [{ op: "add", parent: data.content[0]!.props.id!, slot: "content", type: "Text", props: { body: "<p>Hi</p>" } }],
    });
    expect(res.version).toBe(version + 1);
    expect(res.created).toHaveLength(1);

    const { draft } = await getDocument(scope, id);
    expect((draft.content[0]!.props.content as DocumentData["content"]).at(-1)).toMatchObject({ type: "Text", props: { id: res.created[0], body: "<p>Hi</p>" } });
    const after = await listRevisions(scope, id);
    expect(after).toHaveLength(before.length + 1);
    expect(after.find((r) => r.id === res.revisionId)).toMatchObject({ kind: "checkpoint", label: "Add a text" });
    expect((await getRevision(scope, id, res.revisionId)).data).toEqual(draft);
  });

  it("writes nothing when a command is refused or the version is stale", async () => {
    const data = page();
    const { id, version } = await draftOf(data);
    const before = { doc: await getDocument(scope, id), revisions: await listRevisions(scope, id) };
    const good = { op: "set", id: data.content[0]!.props.id!, props: { align: "center" } } as const;

    const refused = await applyCommands(scope, { id, baseVersion: version, commands: [good, { op: "add", parent: null, slot: null, type: "Nope" }] }).catch((e) => e);
    expect(refused).toBeInstanceOf(ValidationError);
    expect(refused.message).toContain("Nope");
    await expect(applyCommands(scope, { id, baseVersion: version - 1, commands: [good] })).rejects.toBeInstanceOf(ConflictError);

    const after = { doc: await getDocument(scope, id), revisions: await listRevisions(scope, id) };
    expect(after).toEqual(before);
  });

  it("holds a merchant to merchant fields", async () => {
    const data = page();
    const { id, version } = await draftOf(data);
    const commands = [{ op: "set", id: data.content[0]!.props.id!, props: { section: { locked: true } } }] as const;
    await expect(applyCommands(merchant, { id, baseVersion: version, commands })).rejects.toBeInstanceOf(ValidationError);
    expect((await applyCommands({ ...scope, audience: "builder" }, { id, baseVersion: version, commands })).version).toBe(version + 1);
  });
});

describe("saveDraft policy", () => {
  it("refuses a section inside a slot and an unknown choice", async () => {
    const { id, version } = await draftOf(page());
    const nested = page({}, [instantiate(registry, "Section") as never]);
    await expect(saveDraft(scope, { id, data: nested, baseVersion: version })).rejects.toBeInstanceOf(ValidationError);
    await expect(saveDraft(scope, { id, data: page({ scheme: "no-such", width: "no-such" }), baseVersion: version })).rejects.toBeInstanceOf(ValidationError);
    expect((await getDocument(scope, id)).draftVersion).toBe(version);
  });

  it("refuses a block the site has no capability for, unless the page already had it", async () => {
    const { id, version } = await draftOf(page());
    const store = page();
    store.content.push(instantiate(registry, "ProductGrid"));
    await expect(saveDraft(scope, { id, data: store, baseVersion: version })).rejects.toThrow("needs commerce");

    await db.update(site).set({ capabilities: ["commerce"] }).where(eq(site.id, scope.siteId));
    const saved = await saveDraft(scope, { id, data: store, baseVersion: version });
    await db.update(site).set({ capabilities: [] }).where(eq(site.id, scope.siteId));
    expect((await saveDraft(scope, { id, data: store, baseVersion: saved.version })).version).toBe(saved.version + 1);
  });

  it("lets a merchant edit around builder values but not change them", async () => {
    const data = page({ locked: true });
    const { id, version } = await draftOf(data);
    const edit = structuredClone(data);
    (edit.content[0]!.props.content as DocumentData["content"])[0]!.props.text = "Edited";
    const saved = await saveDraft(merchant, { id, data: edit, baseVersion: version });
    expect(saved.version).toBe(version + 1);

    (edit.content[0]!.props.section as Record<string, unknown>).locked = false;
    await expect(saveDraft(merchant, { id, data: edit, baseVersion: saved.version })).rejects.toBeInstanceOf(ValidationError);
  });

  it("lets a merchant restore a version with other builder values", async () => {
    const data = page({ locked: true });
    const { id, version } = await draftOf(data);
    const { revisionId } = await applyCommands(scope, { id, baseVersion: version, commands: [{ op: "set", id: data.content[0]!.props.id!, props: { align: "center" } }] });
    const unlocked = structuredClone(data);
    (unlocked.content[0]!.props.section as Record<string, unknown>).locked = false;
    await saveDraft(scope, { id, data: unlocked, baseVersion: version + 1 });
    await restoreRevision(merchant, { id, revisionId });
    expect((await getDocument(scope, id)).draft.content[0]!.props.section).toMatchObject({ locked: true });
  });
});
