import { describe, expect, it } from "vitest";
import { installWay, type InstallWay } from "../runtime";

const safari = (os: string, rest = "Version/18.1 Mobile/15E148 Safari/604.1", device = "iPhone; CPU iPhone OS") => `Mozilla/5.0 (${device} ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`;
const mac = (rest: string) => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`;
const android = (rest: string, tail = "") => `Mozilla/5.0 (Linux; Android 14; Pixel 8${tail}) AppleWebKit/537.36 (KHTML, like Gecko) ${rest}`;

describe("installWay", () => {
  const cases: [string, string, number, InstallWay][] = [
    ["Safari on an iPhone", safari("18_1"), 5, "iphone"],
    ["Safari on an iPad", safari("16_3", "Version/16.3 Mobile/15E148 Safari/604.1", "iPad; CPU OS"), 5, "ipad"],
    ["an iPad that calls itself a Mac", mac("Version/18.1 Safari/605.1.15"), 5, "ipad"],
    ["Chrome on a recent iPhone", safari("17_2", "CriOS/120.0 Mobile/15E148 Safari/604.1"), 5, "ios-browser"],
    ["Chrome on iOS 16.4, the first that can", safari("16_4", "CriOS/120.0 Mobile/15E148 Safari/604.1"), 5, "ios-browser"],
    ["Chrome on iOS 16.3", safari("16_3", "CriOS/120.0 Mobile/15E148 Safari/604.1"), 5, "open-safari"],
    ["Instagram on an iPhone", safari("18_1", "Mobile/15E148 Instagram 300.0"), 5, "open-safari"],
    ["Facebook on Android", android("Version/4.0 Chrome/120.0 Mobile Safari/537.36 [FB_IAB/FB4A]", "; wv"), 5, "open-chrome"],
    ["another app's web view on Android", android("Version/4.0 Chrome/120.0 Mobile Safari/537.36", "; wv"), 5, "open-chrome"],
    ["Chrome on Android", android("Chrome/120.0 Mobile Safari/537.36"), 5, "menu"],
    ["Firefox on Android", "Mozilla/5.0 (Android 14; Mobile; rv:120.0) Gecko/120.0 Firefox/120.0", 5, "menu"],
    ["Safari 17 on a Mac", mac("Version/17.0 Safari/605.1.15"), 0, "mac"],
    ["Safari 16 on a Mac", mac("Version/16.6 Safari/605.1.15"), 0, "unsupported"],
    ["Chrome on a Mac", mac("Chrome/120.0.0.0 Safari/537.36"), 0, "menu"],
    ["Firefox on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0", 0, "unsupported"],
  ];
  it.each(cases)("%s", (_, userAgent, maxTouchPoints, way) => expect(installWay({ userAgent, maxTouchPoints })).toBe(way));
});
