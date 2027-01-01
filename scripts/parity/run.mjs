#!/usr/bin/env node
import { existsSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { launch } from "./lib/browser.mjs";
import { captureAll } from "./lib/capture.mjs";
import { ROOT, UsageError, baseUrl, jobs, loadTarget, targetNames } from "./lib/config.mjs";
import { diffPage } from "./lib/diff.mjs";
import { recordReel } from "./lib/reel.mjs";
import { writeReport } from "./lib/report.mjs";

const USAGE = `node scripts/parity/run.mjs <command>
  capture <target> [--verify]             reference shots; --verify shoots again and measures the noise
  compare <target> [--candidate <url>]    candidate against the reference
  regress [<target>] [--update]           self targets against their stored baseline
  reel <target> [--candidate <url>]       motion clips, not gated
Options: --page </path>  --width <px>  --inject-css <css> (candidate side only, to prove a failure)`;

const say = (r) => {
  if (r.pass && !r.issues.length) return;
  console.log(`  ${r.pass ? "accepted" : "FAIL"} ${r.path} @${r.width}`);
  for (const i of r.issues) console.log(`    [${i.region}] ${i.type}: ${i.message}${i.accepted ? " (accepted)" : ""}`);
};

function judge(target, list, { refDir, candDir, out, budgets, strict, title }) {
  rmSync(join(out, "img"), { recursive: true, force: true });
  const results = list.map(({ page, slug, width }) => diffPage({ refDir, candDir, outDir: out, slug, width, path: page.path, budgets, accept: strict ? [] : target.accept, fontAliases: strict ? {} : target.fontAliases, strict }));
  results.forEach(say);
  const report = writeReport({ out, title, results, refDir, candDir });
  const failed = results.filter((r) => !r.pass).length;
  const worst = Math.max(...results.map((r) => r.worst));
  console.log(`${target.name}: ${results.length - failed} of ${results.length} pass, worst region ${worst.toFixed(4)} percent. Report: ${relative(ROOT, report)}`);
  return failed;
}

async function main() {
  const { values: opt, positionals } = parseArgs({
    allowPositionals: true,
    options: { page: { type: "string" }, width: { type: "string" }, candidate: { type: "string" }, "inject-css": { type: "string" }, update: { type: "boolean" }, verify: { type: "boolean" }, help: { type: "boolean" } },
  });
  const [command, name] = positionals;
  if (opt.help || !["capture", "compare", "regress", "reel"].includes(command)) throw new UsageError(USAGE);
  const css = opt["inject-css"];
  const withBrowser = async (fn, options) => {
    const browser = await launch(options);
    try {
      return await fn(browser);
    } finally {
      await browser.close();
    }
  };

  if (command === "regress") {
    const targets = (name ? [name] : targetNames()).map(loadTarget).filter((t) => t.kind === "self");
    if (!targets.length) throw new UsageError(`"${name}" is not a self target`);
    return withBrowser(async (browser) => {
      let failed = 0;
      for (const target of targets) {
        const list = jobs(target, opt);
        const [refDir, candDir] = [join(target.dir, "ref"), join(target.dir, "cand")];
        const dir = opt.update ? refDir : candDir;
        if (!opt.update && !existsSync(refDir)) throw new UsageError(`no baseline for "${target.name}". Run regress --update on a clean tree first`);
        if (!opt.page && !opt.width) rmSync(dir, { recursive: true, force: true });
        console.log(`${target.name}: ${opt.update ? "writing baseline" : "capturing"}`);
        const lost = await captureAll(browser, { target, side: "self", base: baseUrl(target, "self"), jobs: list, dir, css: opt.update ? undefined : css });
        failed += lost.length;
        if (!opt.update) failed += judge(target, list, { refDir, candDir, out: join(target.dir, "report"), budgets: target.budgets.regress, strict: true, title: `Regression: ${target.name}` });
      }
      return failed ? 1 : 0;
    });
  }

  const target = loadTarget(name);
  const self = target.kind === "self";
  if (command === "reel") {
    const sides = self ? ["self"] : ["ref", "candidate"];
    return withBrowser(
      async (browser) => {
        let failed = 0;
        for (const side of sides) {
          let base;
          try {
            base = baseUrl(target, side, side === "candidate" ? opt.candidate : undefined);
          } catch (e) {
            console.log(`  skipped: ${e.message}`);
            continue;
          }
          failed += await recordReel(browser, { target, side, base, out: join(target.dir, "report/reel") });
        }
        return failed ? 1 : 0;
      },
      { video: true },
    );
  }
  if (self) throw new UsageError(`"${name}" is a self target, use regress`);
  const list = jobs(target, opt);
  const refDir = join(target.dir, "ref");

  if (command === "capture") {
    const base = baseUrl(target, "ref");
    return withBrowser(async (browser) => {
      console.log(`${target.name}: capturing ${list.length} shots of ${base}`);
      if (!opt.page && !opt.width) rmSync(refDir, { recursive: true, force: true });
      const failed = await captureAll(browser, { target, side: "ref", base, jobs: list, dir: refDir });
      if (!opt.verify || failed.length) return failed.length ? 1 : 0;
      const candDir = join(target.dir, "verify");
      const again = await captureAll(browser, { target, side: "ref", base, jobs: list, dir: candDir });
      const noise = { text: { percent: 0.1, threshold: 0.1 }, layout: { percent: 0.1, threshold: 0.1 }, image: { percent: 0.1, threshold: 0.1 }, box: 0, pageHeight: 0 };
      return judge(target, list, { refDir, candDir, out: join(target.dir, "report-verify"), budgets: noise, strict: true, title: `Capture noise: ${target.name}` }) || again.length ? 1 : 0;
    });
  }

  const base = baseUrl(target, "candidate", opt.candidate);
  if (!existsSync(refDir)) throw new UsageError(`no reference for "${name}". Run capture ${name} first`);
  return withBrowser(async (browser) => {
    const candDir = join(target.dir, "cand");
    if (!opt.page && !opt.width) rmSync(candDir, { recursive: true, force: true });
    await captureAll(browser, { target, side: "candidate", base, jobs: list, dir: candDir, css });
    return judge(target, list, { refDir, candDir, out: join(target.dir, "report"), budgets: target.budgets.compare, strict: false, title: `Parity: ${target.name}` }) ? 1 : 0;
  });
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(e instanceof UsageError ? e.message : e);
  process.exitCode = 2;
}
