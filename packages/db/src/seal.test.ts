import { expect, test } from "bun:test";
import { openSecret, sealSecret } from "./seal";

process.env.QUBO_PREVIEW_SECRET = "test-secret";

test("seal/open round trip, tamper and secret change", () => {
  const s = sealSecret("sk-live-1234");
  expect(s).not.toContain("1234");
  expect(openSecret(s)).toBe("sk-live-1234");
  expect(sealSecret("sk-live-1234")).not.toBe(s);
  const parts = s.split(".");
  expect(openSecret([...parts.slice(0, 3), parts[3].slice(0, -2) + "AA"].join("."))).toBeNull();
  process.env.QUBO_PREVIEW_SECRET = "other";
  expect(openSecret(s)).toBeNull();
  process.env.QUBO_PREVIEW_SECRET = "test-secret";
});
