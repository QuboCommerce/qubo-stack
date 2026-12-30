import { expect, test } from "bun:test";
import { INTEGRATIONS, integrationFields, integrationInput } from "./integrations";

const ok = (kind: keyof typeof INTEGRATIONS, v: unknown) => INTEGRATIONS[kind].config.safeParse(v).success;

test("google_places takes a place id", () => {
  expect(INTEGRATIONS.google_places.config.parse({ placeId: " ChIJN1t_tDeuEmsRUsoyG83frY4 " })).toEqual({ placeId: "ChIJN1t_tDeuEmsRUsoyG83frY4" });
  for (const placeId of ["", "short", "https://maps.google.com/?cid=1"]) expect(ok("google_places", { placeId })).toBe(false);
});

test("ga4 takes one measurement id per hostname and cleans pasted addresses", () => {
  expect(INTEGRATIONS.ga4.config.parse({ ids: [{ hostname: "https://Example.com/nl", id: "g-abc1234567" }] })).toEqual({ ids: [{ hostname: "example.com", id: "G-ABC1234567" }] });
  const row = { hostname: "example.com", id: "G-ABC1234567" };
  expect(ok("ga4", { ids: [] })).toBe(false);
  expect(ok("ga4", { ids: [row, { ...row, hostname: "EXAMPLE.com" }] })).toBe(false);
  expect(ok("ga4", { ids: [{ ...row, id: "UA-1234-1" }] })).toBe(false);
  expect(ok("ga4", { ids: [{ ...row, hostname: "not a host" }] })).toBe(false);
});

test("salonized takes the account name, not an address", () => {
  expect(INTEGRATIONS.salonized.config.parse({ account: "Salon-2" })).toEqual({ account: "salon-2" });
  for (const account of ["", "salon-2.salonized.com", "a/b"]) expect(ok("salonized", { account })).toBe(false);
});

test("form fields follow the schema and rows are read back in order", () => {
  expect(integrationFields("google_places")).toEqual([{ name: "placeId" }]);
  expect(integrationFields("ga4")).toEqual([{ name: "ids", columns: ["hostname", "id"] }]);
  const form = new FormData();
  for (const [hostname, id] of [["a.com", "G-AAAA"], [" ", ""], ["b.com", ""]]) {
    form.append("ids.hostname", hostname);
    form.append("ids.id", id);
  }
  expect(integrationInput("ga4", form)).toEqual({ ids: [{ hostname: "a.com", id: "G-AAAA" }, { hostname: "b.com", id: "" }] });
});
