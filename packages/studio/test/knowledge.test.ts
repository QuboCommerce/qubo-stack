import type { DocumentData } from "@qubo/blocks";
import { document, organization, page, site, siteLocale, siteSettings, translation, user } from "@qubo/db/schema";
import { db } from "@qubo/db/client";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NotFoundError, deleteKnowledge, faqItems, listKnowledge, pageParts, plainText, saveKnowledge, setKnowledgeEnabled, stringsOf, syncKnowledge, type Scope } from "../src";

const tag = `k${Date.now().toString(36)}`;
let orgId = "";
let scope: Scope;
let pageId = "";
let documentId = "";

const doc = (items: { question: string; answer: string }[]): DocumentData =>
  ({
    root: { props: { title: "Practical" } },
    content: [
      { type: "Heading", props: { id: "h1", text: "Park behind the building" } },
      { type: "Faq", props: { id: "faq1", items } },
    ],
    zones: {},
  }) as unknown as DocumentData;

const first = [
  { question: "Is there parking?", answer: "Yes, free." },
  { question: "Do you deliver?", answer: "Within 20 km." },
];

beforeAll(async () => {
  await db.insert(user).values({ id: tag, name: "Knowledge Test", email: `${tag}@knowledge.test` });
  const [org] = await db.insert(organization).values({ name: "Knowledge", slug: tag, city: "Gent", addressLine1: "Kaai 1" }).returning({ id: organization.id });
  orgId = org!.id;
  const [s] = await db.insert(site).values({ organizationId: orgId, name: "Knowledge", slug: tag, locale: "en-GB", ownerId: tag }).returning({ id: site.id });
  scope = { siteId: s!.id };
  await db.insert(siteSettings).values({ siteId: scope.siteId, phone: "+32 9 000 00 00", openingHours: [{ days: ["monday"], opens: "09:00", closes: "17:00" }] as never });
  await db.insert(siteLocale).values([
    { siteId: scope.siteId, locale: "en-GB", isPrimary: true, isPublished: true },
    { siteId: scope.siteId, locale: "nl-BE", isPublished: true },
  ]);
  const [d] = await db.insert(document).values({ siteId: scope.siteId, kind: "page", draftData: doc(first), publishedData: doc(first) }).returning({ id: document.id });
  documentId = d!.id;
  const [p] = await db.insert(page).values({ siteId: scope.siteId, slug: "practical", title: "Practical", locale: "en-GB", state: "PUBLISHED", documentId }).returning({ id: page.id });
  pageId = p!.id;
  await db.insert(translation).values({ siteId: scope.siteId, ownerRef: `document:${documentId}`, locale: "nl-BE", path: "faq1.items.0.question", value: "Is er parking?", sourceHash: "x" } as never);
});

afterAll(async () => {
  if (orgId) await db.delete(organization).where(eq(organization.id, orgId));
  await db.delete(user).where(eq(user.id, tag));
});

describe("reading documents", () => {
  it("turns rich text into lines", () => {
    expect(plainText("<p>Fish &amp; chips</p><ul><li>One</li><li>Two</li></ul>")).toBe("Fish & chips\nOne\nTwo");
    expect(plainText("Under 5 < 6 kg")).toBe("Under 5 < 6 kg");
  });

  it("splits page text and leaves questions to the FAQ entries", () => {
    const parts = pageParts(stringsOf(doc(first)), 30);
    expect(parts.join("\n")).toContain("Park behind the building");
    expect(parts.join("\n")).not.toContain("Do you deliver?");
  });

  it("keeps an item's key when only the translation differs", () => {
    const nl = doc([{ question: "Is er parking?", answer: "Ja." }, first[1]!]);
    expect(faqItems(doc(first), nl).map((f) => f.key)).toEqual(faqItems(doc(first)).map((f) => f.key));
  });
});

describe("sync", () => {
  it("imports, keeps staff edits and switches, and drops what is gone", async () => {
    expect((await syncKnowledge(scope, [])).added).toBe(4);
    const entries = await listKnowledge(scope.siteId);
    expect(entries.find((e) => e.source === "business")?.body).toMatch(/Gent[\s\S]*monday: 09:00 to 17:00/);
    const parking = entries.filter((e) => e.source === "faq" && /parking/.test(e.title));
    expect(parking.map((e) => e.locale).sort()).toEqual(["en-GB", "nl-BE"]);
    expect(new Set(parking.map((e) => e.sourceRef)).size).toBe(1);
    expect(entries.some((e) => e.source === "page")).toBe(false);

    const english = parking.find((e) => e.locale === "en-GB")!;
    await saveKnowledge(scope, { id: english.id, locale: null, title: english.title, body: "Yes, but only after 18:00." });
    const deliver = entries.find((e) => e.title === "Do you deliver?" && e.locale === "en-GB")!;
    await setKnowledgeEnabled(scope, deliver.id, false);
    const changed = doc([first[0]!, { question: "Do you deliver?", answer: "Within 30 km." }]);
    await db.update(document).set({ publishedData: changed }).where(eq(document.id, documentId));

    await syncKnowledge(scope, [pageId]);
    const again = await listKnowledge(scope.siteId);
    expect(again.find((e) => e.id === english.id)).toMatchObject({ body: "Yes, but only after 18:00.", source: "manual", locale: "en-GB" });
    expect(again.find((e) => e.id === deliver.id)).toMatchObject({ body: "Within 30 km.", enabled: false });
    expect(again.find((e) => e.source === "page")?.body).toContain("Park behind the building");

    await db.update(document).set({ publishedData: doc([]) }).where(eq(document.id, documentId));
    await syncKnowledge(scope, []);
    const left = await listKnowledge(scope.siteId);
    expect(left.map((e) => e.source).sort()).toEqual(["business", "manual"]);
    expect((await syncKnowledge(scope, [])).kept).toBe(1);
  });

  it("refuses other sites' entries and deleting synced ones", async () => {
    const [business] = (await listKnowledge(scope.siteId)).filter((e) => e.source === "business");
    await expect(deleteKnowledge(scope, business!.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(setKnowledgeEnabled({ siteId: "00000000-0000-0000-0000-000000000000" }, business!.id, false)).rejects.toBeInstanceOf(NotFoundError);
  });
});
