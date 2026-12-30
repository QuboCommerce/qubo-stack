import { describe, expect, test } from "bun:test";
import { AI_LIMITS, assistantPrompt, handsOver, leavesContact, localeText, overBudget, parseAssistantReply, pickKnowledge, visibleReply, type Knowledge } from "./index";

const entry = (title: string, body: string, more: Partial<Knowledge> = {}): Knowledge => ({ title, body, locale: null, source: "manual", sourceRef: null, ...more });

describe("knowledge", () => {
  const filler = Array.from({ length: 20 }, (_, i) => entry(`Topic ${i}`, "lorem ipsum ".repeat(40)));
  const small = { entries: 3, tokens: 600 };

  test("everything goes along while it fits", () => {
    expect(pickKnowledge(filler, "anything", "en", { entries: 3, tokens: 100_000 })).toHaveLength(20);
  });

  test("past the cap, the closest entries win and the caps hold", () => {
    const parking = entry("Parkeren", "Gratis parkeerplaats achter het gebouw.");
    const mention = entry("Route", "Er is parkeren mogelijk in de straat.");
    const got = pickKnowledge([...filler, mention, parking], "Kan ik gratis parkeren bij jullie?", "nl-BE", small);
    expect(got.map((e) => e.title)).toEqual(["Parkeren", "Route"]);
    expect(pickKnowledge(filler, "lorem ipsum", "en", small).length).toBeLessThanOrEqual(3);
  });

  test("accents and plurals still match", () => {
    const got = pickKnowledge([...filler, entry("Épilation", "Tarifs des séances")], "epilations", "fr", small);
    expect(got[0]?.title).toBe("Épilation");
  });

  test("business details stay in when nothing matches", () => {
    const got = pickKnowledge([...filler, entry("Contact", "Main street 1", { source: "business" })], "zzzz", "en", small);
    expect(got.map((e) => e.title)).toEqual(["Contact"]);
  });

  test("a fact in two languages is sent once, in the visitor's", () => {
    const ref = { source: "faq", sourceRef: "faq:1" };
    const got = pickKnowledge([entry("Prix", "a", { ...ref, locale: "fr-BE" }), entry("Prijs", "b", { ...ref, locale: "nl-BE" })], "q", "nl-BE");
    expect(got.map((e) => e.title)).toEqual(["Prijs"]);
    expect(pickKnowledge([entry("Prix", "a", { ...ref, locale: "fr-BE" })], "q", "nl-BE")).toHaveLength(1);
  });
});

describe("prompt", () => {
  const base = { siteName: "Acme", name: "Robin", persona: "Warm and brief.", hours: "Mon to Fri", locale: "nl-BE", knowledge: [{ title: "Parking", body: "Free behind the building." }] };

  test("carries persona, hours and knowledge, then alternating turns", () => {
    const turns = assistantPrompt({
      ...base,
      messages: [
        { from: "ai", body: "Hello!" },
        { from: "customer", body: "Hi" },
        { from: "system", body: "Started on /" },
        { from: "customer", body: "Where can I park?" },
        { from: "staff", name: "Sam", body: "Behind the building." },
        { from: "customer", body: "Thanks" },
      ],
    });
    for (const part of ["Acme", "Robin", "Warm and brief.", "Mon to Fri", "Free behind the building.", "nl-BE"]) expect(turns[0]!.content).toContain(part);
    expect(turns.slice(1)).toEqual([
      { role: "user", content: "Hi\nWhere can I park?" },
      { role: "assistant", content: "Behind the building." },
      { role: "user", content: "Thanks" },
    ]);
  });
});

describe("handover marker", () => {
  test("is read and never shown", () => {
    expect(parseAssistantReply('I don\'t know that.\n{"handover": true, "reason": "not_covered"}')).toEqual({ text: "I don't know that.", handover: "not_covered" });
    expect(parseAssistantReply('Sure!\n```json\n{ "handover": true, "reason": "requested" }\n```')).toEqual({ text: "Sure!", handover: "requested" });
    expect(parseAssistantReply('Fine. {"handover": false}')).toEqual({ text: "Fine.", handover: null });
    expect(parseAssistantReply("Use {braces} freely.")).toEqual({ text: "Use {braces} freely.", handover: null });
  });

  test("cut off by the token limit still counts", () => {
    expect(parseAssistantReply('No idea. {"handover": true, "rea')).toEqual({ text: "No idea.", handover: "not_covered" });
  });

  test("no prefix of a streaming reply leaks it", () => {
    const full = 'I don\'t know.\n```json\n{"handover": true, "reason": "requested"}';
    for (let i = 0; i <= full.length; i++) expect("I don't know.".startsWith(visibleReply(full.slice(0, i)).replace(/`+$/, ""))).toBe(true);
    expect(visibleReply(full)).toBe("I don't know.");
  });

  test("contact details are recognised, order numbers and prices are not", () => {
    for (const s of ["mail me: jo@example.com", "bel +32 470 12 34 56", "0470/12.34.56 aub"]) expect(leavesContact(s)).toBe(true);
    for (const s of ["order 100234567", "between 100 and 1500 euro", "2026-01-12", "#0012345678"]) expect(leavesContact(s)).toBe(false);
  });

  test("site rules decide, limits and errors always hand over", () => {
    const off = { onRequest: false, onNoAnswer: false, onContact: false };
    expect((["requested", "contact", "not_covered", "limit", "error"] as const).filter((r) => handsOver(r, off))).toEqual(["limit", "error"]);
  });
});

test("the assistant has its own cap inside the organisation's budget", () => {
  const cap = AI_LIMITS.assistantMonthlyTokens;
  expect(overBudget("assistant", { tokens: cap, assistantTokens: cap }, null)).toBe(true);
  expect(overBudget("draft", { tokens: cap, assistantTokens: cap }, null)).toBe(false);
  expect(overBudget("assistant", { tokens: 100, assistantTokens: 0 }, 100)).toBe(true);
  expect(overBudget("assistant", { tokens: 99, assistantTokens: 99 }, 100)).toBe(false);
});

test("texts fall back from locale to language to the primary locale", () => {
  const texts = { "fr-BE": "Bonjour", "nl-NL": "Hallo", "en-GB": " " };
  expect(localeText(texts, "nl-BE", "fr-BE")).toBe("Hallo");
  expect(localeText(texts, "en-GB", "fr-BE")).toBe("Bonjour");
  expect(localeText({}, "nl-BE", "fr-BE")).toBeNull();
});
