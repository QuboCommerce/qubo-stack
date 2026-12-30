import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import { contextOptions, prime } from "./browser.mjs";
import { initScript, measure, signature, warm } from "./inpage.mjs";

const STILL = `*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;caret-color:transparent!important}`;
const TILE = 2000;

/** Without a selector a region is the element whose id is its name, which is a Qubo section's anchor. */
const regionsFor = (page, side) =>
  (page.regions ?? []).map((r) => ({ name: r.name, kind: r.kind ?? "layout", selector: (side === "candidate" ? r.candidate : r.ref) ?? `#${r.name}` }));

/** `masks` and `hide` entries are a selector for both sides, or `{ ref, candidate }`. */
const selectorsFor = (list, side) => list.map((m) => (typeof m === "string" ? m : m[side])).filter(Boolean);

const urlOf = (base, def, side) => {
  const query = side === "candidate" ? def.candidateQuery : def.query;
  return `${base}${(side === "candidate" && def.candidatePath) || def.path}${query ? `?${query}` : ""}`;
};

/** The storefront answers from a timed cache and refreshes it after a stale hit, so each page is opened once before it counts. */
async function refresh(context, urls) {
  const page = await context.newPage();
  for (const url of urls) await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => undefined);
  await page.waitForTimeout(3000);
  await page.close();
}

const STEPS = {
  wait: (page, ms) => page.waitForTimeout(ms),
  waitFor: (page, sel) => page.waitForSelector(sel, { timeout: 15000 }),
  click: (page, sel) => page.click(sel),
  eval: (page, js) => page.evaluate(js),
};

/** Chromium cannot paint a surface over 16384 device pixels, so tall pages are shot in tiles and joined. */
async function shoot(page, { width, height, scale, masks }) {
  const out = new PNG({ width: width * scale, height: height * scale });
  for (let y = 0; y < height; y += TILE) {
    const h = Math.min(TILE, height - y);
    const tile = PNG.sync.read(
      await page.screenshot({ fullPage: true, clip: { x: 0, y, width, height: h }, mask: masks.map((m) => page.locator(m)), maskColor: "#808080", animations: "allow", caret: "initial" }),
    );
    PNG.bitblt(tile, out, 0, 0, tile.width, tile.height, 0, y * scale);
  }
  return PNG.sync.write(out, { deflateLevel: 6 });
}

async function capturePage(context, { target, side, base, page: def, width, slug, dir, css, final }) {
  const page = await context.newPage();
  const [masks, hide] = [selectorsFor(target.masks, side), selectorsFor(target.hide, side)];
  try {
    const url = urlOf(base, def, side);
    const res = await page.goto(url, { waitUntil: "load", timeout: 120000 });
    if (!res.ok()) throw new Error(`${url} answered ${res.status()}`);
    await page.addStyleTag({ content: `${STILL}${hide.map((h) => `${h}{display:none!important}`).join("")}${css ?? ""}` });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined);
    await page.evaluate(warm);
    for (const step of def.settle ?? []) {
      const [[name, arg]] = Object.entries(step);
      if (!STEPS[name]) throw new Error(`unknown settle step "${name}"`);
      await STEPS[name](page, arg);
    }
    let settled = false;
    for (let i = 0, same = 0, last = ""; i < 40 && !settled; i++) {
      const now = await page.evaluate(signature);
      same = now === last ? same + 1 : 0;
      last = now;
      settled = same >= 4;
      if (!settled) await page.waitForTimeout(250);
    }
    await page.evaluate(() => void (window.__quboParityFrozen = true));
    const data = await page.evaluate(measure, { regions: regionsFor(def, side), auto: target.autoRegions, masks, hide });
    const system = data.fonts.system.filter((f) => !(target.allowFonts ?? []).includes(f));
    if (system.length) throw new Error(`${url} at ${width}: no loaded web font for ${system.join(", ")}`);
    if (data.missing.length && side !== "candidate") throw new Error(`${url} at ${width}: no element for region ${data.missing.join(", ")}`);
    if (data.broken.length && !final) throw new Error(`${data.broken.length} broken images`);
    const scale = contextOptions(width).deviceScaleFactor;
    const png = await shoot(page, { width, height: data.height, scale, masks });
    const { texts, ...geometry } = data;
    if (!dir) return png;
    mkdirSync(join(dir, slug), { recursive: true });
    writeFileSync(join(dir, slug, `${width}.png`), png);
    writeFileSync(join(dir, slug, `${width}.json`), JSON.stringify({ url, width, scale, settled, ...geometry }, null, 1));
    writeFileSync(join(dir, slug, `${width}.lines.json`), JSON.stringify(texts, null, 1));
    return { settled, broken: data.broken, height: data.height, regions: data.regions.length, lines: texts.length };
  } finally {
    await page.close();
  }
}

async function openContext(browser, { target, side, base, width }) {
  const context = await browser.newContext({ ...contextOptions(width), reducedMotion: "reduce" });
  await prime(context, base, target.prime[side] ?? target.prime.self);
  await context.addInitScript(initScript);
  return context;
}

/**
 * About one context in twelve rasterises some web font glyphs a fraction of a pixel off, for its whole life.
 * That is over the regress budget, so self targets use a context that agrees with another one on the probe page.
 */
async function steadyContext(browser, options) {
  const { target, width, log } = options;
  const page = target.pages.find((p) => p.path === target.probe) ?? target.pages[0];
  const seen = new Map();
  let context;
  for (let i = 0; i < 5; i++) {
    context = await openContext(browser, options);
    const png = await capturePage(context, { ...options, page, final: true }).catch(() => null);
    const hash = png && createHash("sha1").update(png).digest("hex");
    if (hash && seen.has(hash)) {
      if (seen.size > 1) log(`  @${width}: skipped a context with different glyph rendering`);
      await Promise.all([...seen.values()].map((c) => c.close()));
      return context;
    }
    seen.set(hash ?? i, context);
  }
  log(`  @${width}: no two contexts agree on ${page.path}, expect noise`);
  await Promise.all([...seen.values()].filter((c) => c !== context).map((c) => c.close()));
  return context;
}

/** Captures jobs one page at a time, with one retry each. Returns the failures. */
export async function captureAll(browser, { target, side, base, jobs, dir, css, log = console.log }) {
  const failures = [];
  let fresh = side === "ref";
  for (const width of [...new Set(jobs.map((j) => j.width))]) {
    const options = { target, side, base, width, log };
    if (!fresh) {
      const context = await openContext(browser, options);
      await refresh(context, [...new Set(jobs.map((j) => urlOf(base, j.page, side)))]);
      await context.close();
      fresh = true;
    }
    const context = await (side === "self" ? steadyContext : openContext)(browser, options);
    for (const job of jobs.filter((j) => j.width === width)) {
      const label = `${side} ${job.page.path} @${width}`;
      for (const ext of ["png", "json", "lines.json"]) rmSync(join(dir, job.slug, `${width}.${ext}`), { force: true });
      for (let attempt = 1; ; attempt++) {
        try {
          const r = await capturePage(context, { target, side, base, dir, css, final: attempt === 2, ...job });
          log(`  ${label}: ${r.height}px, ${r.regions} regions, ${r.lines} line maps${r.settled ? "" : ", STILL MOVING"}${r.broken.length ? `, broken images: ${r.broken.join(" ")}` : ""}`);
          break;
        } catch (e) {
          const message = e.message.split("\n")[0];
          if (attempt === 2) {
            log(`  ${label}: FAILED ${message}`);
            failures.push({ ...job, message });
            break;
          }
          log(`  ${label}: retry after ${message}`);
        }
      }
    }
    await context.close();
  }
  return failures;
}
