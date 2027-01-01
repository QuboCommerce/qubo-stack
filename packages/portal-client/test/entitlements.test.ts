import { describe, expect, it } from "vitest";
import { FREE_LIMITS } from "@qubo/protocol";
import { entitlementsFor, type PortalLink } from "../src";

const claims = (exp: number) => ({
  iss: "portal", sub: "ins_1", organizationId: "org_1", plan: "growth", iat: exp - 100, exp, grace: 7 * 86400,
  limits: { orgs: 2, sites: 4, instances: 2, seats: 6, customDomainsPerSite: null, cubiclesPerSite: 10 }, features: ["ai"],
});
const linkWith = (licenseClaims: unknown) => ({ instanceId: "ins_1", licenseClaims }) as unknown as PortalLink;

describe("entitlementsFor", () => {
  it("unlinked = Free", () => {
    expect(entitlementsFor(null)).toMatchObject({ source: "unlinked", plan: "free", limits: FREE_LIMITS });
  });
  it("valid licence", () => {
    expect(entitlementsFor(linkWith(claims(1000)), 900)).toMatchObject({ source: "licence", plan: "growth", limits: { sites: 4 } });
  });
  it("a licence signed before screens were limited still counts, with one screen per site", () => {
    expect(entitlementsFor(linkWith(claims(1000)), 900)).toMatchObject({ source: "licence", plan: "growth", limits: { sites: 4, screensPerSite: 1 } });
  });
  it("keeps plan limits during grace", () => {
    expect(entitlementsFor(linkWith(claims(1000)), 1000 + 3 * 86400)).toMatchObject({ source: "grace", limits: { sites: 4 } });
  });
  it("falls back to Free after grace, never below", () => {
    expect(entitlementsFor(linkWith(claims(1000)), 1000 + 8 * 86400)).toMatchObject({ source: "expired", plan: "free", limits: FREE_LIMITS });
  });
  it("garbage claims = Free", () => {
    expect(entitlementsFor(linkWith({ nope: 1 }))).toMatchObject({ source: "expired", limits: FREE_LIMITS });
  });
});
