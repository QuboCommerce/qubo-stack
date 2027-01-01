import { describe, expect, it } from "bun:test";
import { timeAgo } from "./reviews";

describe("timeAgo", () => {
  it("picks the largest unit that fits, in the page's language", () => {
    const now = Date.parse("2027-01-10T12:00:00Z");
    expect(timeAgo("2026-11-01T12:00:00Z", "nl-BE", now)).toBe("2 maanden geleden");
    expect(timeAgo("2027-01-09T12:00:00Z", "en", now)).toBe("yesterday");
    expect(timeAgo("2027-01-11T12:00:00Z", "en", now)).toBe("today");
    expect(timeAgo(null, "en", now)).toBe("");
    expect(timeAgo("soon", "en", now)).toBe("");
  });
});
