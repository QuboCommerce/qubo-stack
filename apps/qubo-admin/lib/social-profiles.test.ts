import { describe, expect, it } from "bun:test";
import { parseSocialProfiles } from "./social-profiles";

describe("social profiles", () => {
  it("reads one address per line, adds https and drops blanks and duplicates", () => {
    expect(parseSocialProfiles("https://www.instagram.com/example\r\n\r\n tiktok.com/@example \nhttps://tiktok.com/@example")).toEqual({
      urls: ["https://www.instagram.com/example", "https://tiktok.com/@example"],
    });
    expect(parseSocialProfiles(" \n")).toEqual({ urls: [] });
  });

  it("names the first line that is not a web address", () => {
    for (const bad of ["@example", "@example.studio", "javascript:alert(1)", "mailto:a@example.test", "two words"]) {
      expect(parseSocialProfiles(`https://example.test/a\n${bad}`)).toEqual({ urls: [], invalid: bad });
    }
  });
});
