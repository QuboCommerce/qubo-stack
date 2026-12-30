import { mkdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { contextOptions, prime } from "./browser.mjs";

const CLIPS = {
  intro: { width: 1440, async run() {} , hold: 9000 },
  scroll: {
    width: 1440,
    skipIntro: true,
    async run(page) {
      for (const dy of [...Array(12).fill(150), ...Array(12).fill(-150)]) {
        await page.mouse.wheel(0, dy);
        await page.waitForTimeout(120);
      }
    },
  },
  menu: {
    width: 430,
    skipIntro: true,
    async run(page, s) {
      await page.locator(s.menuOpen).filter({ visible: true }).first().click();
      await page.waitForTimeout(2000);
      if (s.menuClose) await page.locator(s.menuClose).filter({ visible: true }).first().click();
      else await page.keyboard.press("Escape");
    },
  },
  navigate: {
    width: 1440,
    skipIntro: true,
    async run(page, s) {
      await page.locator(s.link).filter({ visible: true }).first().click();
      await page.waitForTimeout(2500);
    },
  },
};

/** Records the motion clips for one side. Not gated: a clip that fails is reported and skipped. */
export async function recordReel(browser, { target, side, base, out, log = console.log }) {
  const steps = target.reel?.[side] ?? {};
  const home = target.pages.find((p) => p.path === "/");
  mkdirSync(out, { recursive: true });
  let failed = 0;
  for (const [name, clip] of Object.entries(CLIPS)) {
    const options = contextOptions(clip.width);
    const context = await browser.newContext({ ...options, recordVideo: { dir: join(out, "raw"), size: options.viewport } });
    const { session, ...rest } = target.prime[side] ?? {};
    await prime(context, base, clip.skipIntro ? { ...rest, session } : rest);
    const page = await context.newPage();
    try {
      const query = side === "candidate" ? home?.candidateQuery : home?.query;
      await page.goto(`${base}/${clip.skipIntro && query ? `?${query}` : ""}`, { waitUntil: "load", timeout: 120000 });
      await page.waitForTimeout(clip.hold ?? 1500);
      await clip.run(page, steps);
      await page.waitForTimeout(1200);
    } catch (e) {
      failed++;
      log(`  ${side} ${name}: FAILED ${e.message.split("\n")[0]}`);
    }
    const video = page.video();
    await context.close();
    renameSync(await video.path(), join(out, `${name}.${side}.webm`));
    log(`  ${join(out, `${name}.${side}.webm`)}`);
  }
  rmSync(join(out, "raw"), { recursive: true, force: true });
  return failed;
}
