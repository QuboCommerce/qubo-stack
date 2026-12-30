import { hashText, registry, walkNodes, type DocumentData, type TranslatableString } from "@qubo/blocks";
import { document, knowledgeEntry, organization, page, site, siteLocale, siteSettings, type OpeningHoursRule } from "@qubo/db/schema";
import { and, asc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { stringsOf } from "./content";
import { db, type Scope } from "./db";
import { NotFoundError, ValidationError } from "./errors";
import { renderableDocument } from "./translations";

export type KnowledgeEntry = typeof knowledgeEntry.$inferSelect;
export type KnowledgeSource = KnowledgeEntry["source"];
/** One entry as read from the site, before it is compared with what is stored. */
export type SyncedEntry = { sourceRef: string; source: Exclude<KnowledgeSource, "manual">; locale: string | null; title: string; body: string };

export const KNOWLEDGE_LIMITS = { title: 300, body: 8000, entries: 1000 } as const;
/** Page text is cut into parts of about this size, so ranking can pick the relevant part. */
const PART_CHARS = 3000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };
/** Text of a rich or plain field, block ends as line breaks. */
export const plainText = (html: string) =>
  html
    .replace(/<br\s*\/?>|<\/(?:p|li|h[1-6]|div|tr)>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e: string) => ENTITIES[e]!)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n\s*/g, "\n")
    .trim();

const FAQ_BLOCKS = new Set(["Faq", "ChapterFaq"]);

/** Every question and answer in a document, keyed so the same item keeps its key in other languages. */
export function faqItems(primary: DocumentData, shown: DocumentData = primary): { key: string; question: string; answer: string }[] {
  const read = (data: DocumentData) => {
    const nodes = new Map<string, { question?: unknown; answer?: unknown }[]>();
    walkNodes(data, registry, ({ node }) => {
      if (FAQ_BLOCKS.has(node.type) && Array.isArray(node.props.items)) nodes.set(String(node.props.id), node.props.items);
    });
    return nodes;
  };
  const text = (v: unknown) => (typeof v === "string" ? plainText(v) : "");
  const translated = read(shown);
  const out: { key: string; question: string; answer: string }[] = [];
  for (const [nodeId, items] of read(primary)) {
    items.forEach((item, i) => {
      const local = translated.get(nodeId)?.[i] ?? item;
      const question = text(local.question);
      const answer = text(local.answer);
      if (question && answer) out.push({ key: `${nodeId}:${hashText(text(item.question))}`, question, answer });
    });
  }
  return out;
}

/** A page's own text in reading order, without image descriptions, repeated lines or the questions `faqItems` covers. */
export function pageParts(strings: TranslatableString[], size = PART_CHARS): string[] {
  const seen = new Set<string>();
  const parts: string[] = [];
  let current = "";
  for (const s of strings) {
    if (s.kind === "alt" || FAQ_BLOCKS.has(s.type)) continue;
    const line = plainText(s.value);
    if (!line || seen.has(line)) continue;
    seen.add(line);
    if (current && current.length + line.length > size) {
      parts.push(current);
      current = "";
    }
    current = current ? `${current}\n${line}` : line.slice(0, KNOWLEDGE_LIMITS.body);
  }
  return current ? [...parts, current] : parts;
}

type Business = {
  siteName: string;
  phone: string | null;
  email: string | null;
  openingHours: OpeningHoursRule[];
  org: { legalName: string | null; companyNumber: string | null; vatNumber: string | null; addressLine1: string | null; addressLine2: string | null; postalCode: string | null; city: string | null; country: string | null } | null;
};

export function businessText(b: Business): string {
  const address = [b.org?.addressLine1, b.org?.addressLine2, [b.org?.postalCode, b.org?.city].filter(Boolean).join(" "), b.org?.country].filter(Boolean).join(", ");
  const rows: [string, string | null | undefined][] = [
    ["Name", b.siteName],
    ["Phone", b.phone],
    ["E-mail", b.email],
    ["Address", b.org?.addressLine1 || b.org?.city ? address : null],
    ["Opening hours", b.openingHours.map((h) => `${h.days.join(", ")}: ${h.opens} to ${h.closes}`).join("; ")],
    ["Legal name", b.org?.legalName],
    ["Company number", b.org?.companyNumber],
    ["VAT number", b.org?.vatNumber],
  ];
  return rows.flatMap(([k, v]) => (v ? [`${k}: ${v}`] : [])).join("\n");
}

/** Reads everything the site publishes that the assistant may use. `pages`: ids whose whole text is wanted. */
async function readSite(siteId: string, pages: string[]): Promise<SyncedEntry[]> {
  const [[row], locales, docs] = await Promise.all([
    db
      .select({ siteName: site.name, locale: site.locale, settings: siteSettings, org: organization })
      .from(site)
      .innerJoin(organization, eq(organization.id, site.organizationId))
      .leftJoin(siteSettings, eq(siteSettings.siteId, site.id))
      .where(eq(site.id, siteId))
      .limit(1),
    db.select({ locale: siteLocale.locale, isPrimary: siteLocale.isPrimary, isPublished: siteLocale.isPublished }).from(siteLocale).where(eq(siteLocale.siteId, siteId)),
    db
      .select({ id: document.id, pageId: page.id, title: page.title })
      .from(document)
      .leftJoin(page, eq(page.documentId, document.id))
      .where(and(eq(document.siteId, siteId), isNotNull(document.publishedData), or(sql`${document.kind} <> 'page'`, eq(page.state, "PUBLISHED"))))
      .orderBy(asc(document.createdAt)),
  ]);
  if (!row) throw new NotFoundError("Site");
  const primary = locales.find((l) => l.isPrimary)?.locale ?? row.locale;
  const others = locales.filter((l) => l.isPublished && l.locale !== primary).map((l) => l.locale);

  const out: SyncedEntry[] = [];
  const business = businessText({ siteName: row.siteName, phone: row.settings?.phone ?? null, email: row.settings?.email ?? null, openingHours: row.settings?.openingHours ?? [], org: row.org });
  if (business) out.push({ sourceRef: "business", source: "business", locale: null, title: "Business details", body: business });

  // A fact nobody translated is stored once; the assistant falls back to the primary language itself.
  const asked = new Set<string>();
  for (const doc of docs) {
    const source = await renderableDocument(siteId, doc.id);
    if (!source) continue;
    const wanted = Boolean(doc.pageId && pages.includes(doc.pageId));
    const hasFaq = faqItems(source).length > 0;
    if (!wanted && !hasFaq) continue;
    for (const locale of [primary, ...others]) {
      const shown = locale === primary ? source : await renderableDocument(siteId, doc.id, locale);
      if (!shown) continue;
      for (const f of faqItems(source, shown)) {
        // The same question on the home page and the questions page is one fact.
        const twin = `${f.question}\n${f.answer}`;
        if (asked.has(twin)) continue;
        asked.add(twin);
        out.push({ sourceRef: `faq:${doc.id}:${f.key}`, source: "faq", locale, title: f.question.slice(0, KNOWLEDGE_LIMITS.title), body: f.answer.slice(0, KNOWLEDGE_LIMITS.body) });
      }
      if (!wanted) continue;
      pageParts(stringsOf(shown)).forEach((body, i) => {
        const twin = `page\n${body}`;
        if (asked.has(twin)) return;
        asked.add(twin);
        out.push({ sourceRef: `page:${doc.pageId}:${i}`, source: "page", locale, title: doc.title!, body });
      });
    }
  }
  return [...new Map(out.map((e) => [refKey(e), e])).values()].slice(0, KNOWLEDGE_LIMITS.entries);
}

const refKey = (e: { sourceRef: string | null; locale: string | null }) => `${e.sourceRef}\n${e.locale ?? ""}`;

export type SyncResult = { added: number; updated: number; removed: number; kept: number };

/**
 * "Sync from site": imports questions, business details and the chosen pages.
 * Entries staff edited (`manual`) are never overwritten, a disabled entry stays
 * disabled, and entries whose source is gone are removed.
 */
export async function syncKnowledge(scope: Scope, pages: string[]): Promise<SyncResult> {
  const found = await readSite(scope.siteId, pages);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`knowledge:${scope.siteId}`}))`);
    const stored = await tx.select().from(knowledgeEntry).where(and(eq(knowledgeEntry.siteId, scope.siteId), isNotNull(knowledgeEntry.sourceRef)));
    const byRef = new Map(stored.map((e) => [refKey(e), e]));
    const result: SyncResult = { added: 0, updated: 0, removed: 0, kept: 0 };
    const now = new Date();
    const fresh: SyncedEntry[] = [];
    for (const e of found) {
      const old = byRef.get(refKey(e));
      byRef.delete(refKey(e));
      if (!old) fresh.push(e);
      else if (old.source === "manual" || (old.title === e.title && old.body === e.body)) result.kept++;
      else {
        await tx.update(knowledgeEntry).set({ title: e.title, body: e.body, updatedAt: now }).where(eq(knowledgeEntry.id, old.id));
        result.updated++;
      }
    }
    if (fresh.length) await tx.insert(knowledgeEntry).values(fresh.map((e) => ({ ...e, siteId: scope.siteId, updatedAt: now })));
    result.added = fresh.length;
    const gone = [...byRef.values()].filter((e) => e.source !== "manual").map((e) => e.id);
    if (gone.length) await tx.delete(knowledgeEntry).where(inArray(knowledgeEntry.id, gone));
    result.removed = gone.length;
    return result;
  });
}

export async function listKnowledge(siteId: string): Promise<KnowledgeEntry[]> {
  return db.select().from(knowledgeEntry).where(eq(knowledgeEntry.siteId, siteId)).orderBy(asc(knowledgeEntry.source), asc(knowledgeEntry.title), asc(knowledgeEntry.locale)).limit(KNOWLEDGE_LIMITS.entries * 2);
}

const own = (scope: Scope, id: string) => and(eq(knowledgeEntry.id, id), eq(knowledgeEntry.siteId, scope.siteId));

/** Adds an entry, or edits one. An edited synced entry becomes `manual`, so the next sync keeps the edit. */
export async function saveKnowledge(scope: Scope, input: { id?: string | null; locale: string | null; title: string; body: string }): Promise<string> {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || !body || title.length > KNOWLEDGE_LIMITS.title || body.length > KNOWLEDGE_LIMITS.body) throw new ValidationError([]);
  if (!input.id) {
    const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(knowledgeEntry).where(eq(knowledgeEntry.siteId, scope.siteId));
    if ((count?.n ?? 0) >= KNOWLEDGE_LIMITS.entries * 2) throw new ValidationError([]);
    const [row] = await db.insert(knowledgeEntry).values({ siteId: scope.siteId, locale: input.locale, title, body }).returning({ id: knowledgeEntry.id });
    return row!.id;
  }
  // A synced entry's language is part of its identity; changing it would let the next sync import it again.
  const [row] = await db
    .update(knowledgeEntry)
    .set({ title, body, source: "manual", updatedAt: new Date(), locale: sql`case when ${knowledgeEntry.sourceRef} is null then ${input.locale} else ${knowledgeEntry.locale} end` })
    .where(own(scope, input.id))
    .returning({ id: knowledgeEntry.id });
  if (!row) throw new NotFoundError("Entry");
  return row.id;
}

export async function setKnowledgeEnabled(scope: Scope, id: string, enabled: boolean) {
  const rows = await db.update(knowledgeEntry).set({ enabled, updatedAt: new Date() }).where(own(scope, id)).returning({ id: knowledgeEntry.id });
  if (!rows.length) throw new NotFoundError("Entry");
}

/** Only entries staff wrote or edited; a synced one would come back, so it is disabled instead. */
export async function deleteKnowledge(scope: Scope, id: string) {
  const rows = await db.delete(knowledgeEntry).where(and(own(scope, id), eq(knowledgeEntry.source, "manual"))).returning({ id: knowledgeEntry.id });
  if (!rows.length) throw new NotFoundError("Entry");
}
