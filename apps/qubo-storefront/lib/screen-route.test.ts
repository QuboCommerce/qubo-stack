import { describe, expect, it } from "bun:test";
import { screenRoute } from "./screen-route";

describe("screenRoute", () => {
  it("knows the default screen, a token and its stage", () => {
    expect(screenRoute("/screen")).toEqual({ token: "default", stage: false });
    expect(screenRoute("/screen/")).toEqual({ token: "default", stage: false });
    expect(screenRoute("/screen/aB3_-x")).toEqual({ token: "aB3_-x", stage: false });
    expect(screenRoute("/screen/default/stage")).toEqual({ token: "default", stage: true });
  });
  it("leaves every other path to the site", () => {
    for (const p of ["/", "/screens", "/screenshot", "/screen/a/b", "/screen/a/stage/b", "/screen/a%2Fb", "/blog/screen"]) expect(screenRoute(p)).toBeNull();
  });
});
