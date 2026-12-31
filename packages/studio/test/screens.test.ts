import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@qubo/db/client";
import { document, organization, page, screen, site, user } from "@qubo/db/schema";
import { and, eq } from "drizzle-orm";
import {
  LimitError,
  NotFoundError,
  ValidationError,
  createPage,
  createScreen,
  deletePage,
  deleteScreen,
  listScreens,
  publish,
  screenOnline,
  screenState,
  screenView,
  touchScreen,
  updatePage,
  updateScreen,
  type Scope,
} from "../src";

const tag = `t${Date.now().toString(36)}`;
const userId = `studio-screen-${tag}`;
let orgId = "";
let a: Scope;
let b: Scope;

const newPage = async (scope: Scope, title: string) => {
  const p = await createPage(scope, { title, data: { root: { props: { kind: "screen" } }, content: [] } });
  return { id: p.id, documentId: p.documentId! };
};
const clear = () => db.delete(screen).where(eq(screen.siteId, a.siteId));

beforeAll(async () => {
  await db.insert(user).values({ id: userId, name: "Screen Test", email: `${tag}@screen.test` });
  const [org] = await db.insert(organization).values({ name: "Screens", slug: `screens-${tag}` }).returning();
  orgId = org!.id;
  const rows = await db
    .insert(site)
    .values(["a", "b"].map((k) => ({ organizationId: orgId, name: k, slug: `${k}-${tag}`, ownerId: userId, locale: "en" })))
    .returning();
  [a, b] = rows.map((r) => ({ siteId: r.id, userId })) as [Scope, Scope];
});

afterAll(async () => {
  if (orgId) await db.delete(organization).where(eq(organization.id, orgId));
  await db.delete(user).where(eq(user.id, userId));
});

describe("screen quota", () => {
  it("refuses one more than the plan covers, per site", async () => {
    await clear();
    await createScreen(a, { name: "One" }, 1);
    await expect(createScreen(a, { name: "Two" }, 1)).rejects.toBeInstanceOf(LimitError);
    await createScreen(b, { name: "Other site" }, 1);
    await createScreen(a, { name: "Two" }, null);
    expect(await listScreens(a)).toHaveLength(2);
  });

  it("holds when several people add one at the same moment", async () => {
    await clear();
    const results = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => createScreen(a, { name: `S${i}` }, 2)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(await listScreens(a)).toHaveLength(2);
  });
});

describe("screen settings", () => {
  it("has one default at a time, and the first screen is it", async () => {
    await clear();
    const one = await createScreen(a, { name: "One" }, null);
    const two = await createScreen(a, { name: "Two" }, null);
    expect([one.isDefault, two.isDefault]).toEqual([true, false]);
    await updateScreen(a, two.id, { isDefault: true });
    expect((await listScreens(a)).filter((s) => s.isDefault).map((s) => s.id)).toEqual([two.id]);
    expect((await screenState(a.siteId, "default"))?.id).toBe(two.id);
  });

  it("a new address cuts the old one off", async () => {
    await clear();
    const s = await createScreen(a, { name: "One" }, null);
    const next = await updateScreen(a, s.id, { newToken: true });
    expect(await screenState(a.siteId, s.token)).toBeNull();
    expect((await screenState(a.siteId, next.token))?.id).toBe(s.id);
  });

  it("stays inside its own site", async () => {
    await clear();
    const s = await createScreen(a, { name: "One" }, null);
    const foreign = await newPage(b, `Foreign ${tag}`);
    expect(await screenState(b.siteId, s.token)).toBeNull();
    await expect(updateScreen(b, s.id, { name: "Mine" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(deleteScreen(b, s.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(updateScreen(a, s.id, { documentId: foreign.documentId })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("screen playback", () => {
  it("plays only published content and gets a new version with every change to it", async () => {
    await clear();
    const p = await newPage(a, `Menu ${tag}`);
    const s = await createScreen(a, { name: "One", documentId: p.documentId }, null);
    const version = async () => (await screenState(a.siteId, s.token))?.version;
    expect(await version()).toBeNull();
    expect(await screenView(a.siteId, s.token)).toBeNull();

    await publish(a, { id: p.documentId });
    const first = await version();
    expect(first).toBeTruthy();
    expect(await version()).toBe(first);
    expect((await screenView(a.siteId, s.token))?.data.root?.props).toMatchObject({ kind: "screen" });

    await publish(a, { id: p.documentId });
    const second = await version();
    expect(second).not.toBe(first);
    await updateScreen(a, s.id, { orientation: "portrait" });
    expect(await version()).not.toBe(second);

    await deletePage(a, p.id);
    expect((await db.select().from(document).where(eq(document.id, p.documentId))).length).toBe(0);
    expect(await version()).toBeNull();
  });

  it("records a check-in at most once per ten seconds", async () => {
    await clear();
    const s = await createScreen(a, { name: "One" }, null);
    await touchScreen(s.id, { width: 1920, height: 1080 });
    await touchScreen(s.id, { width: 1, height: 1 });
    const [row] = await listScreens(a);
    expect(row!.lastSeenInfo).toMatchObject({ width: 1920 });
    expect(screenOnline(row!.lastSeenAt)).toBe(true);
    expect(screenOnline(row!.lastSeenAt, Date.now() + 91_000)).toBe(false);
  });
});

it("keeps /screen free for screens", async () => {
  for (const slug of ["screen", "screen/bar"]) await expect(createPage(a, { title: "x", slug })).rejects.toBeInstanceOf(ValidationError);
  const [p] = await db.select().from(page).where(and(eq(page.siteId, b.siteId))).limit(1);
  await expect(updatePage(b, p!.id, { slug: "screen" })).rejects.toBeInstanceOf(ValidationError);
  await expect(createPage(a, { title: "x", slug: `screens-${tag}` })).resolves.toBeTruthy();
});
