import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const OUT = join(ROOT, ".scratch/parity");
const TARGETS = join(ROOT, "scripts/parity/targets");

export const WIDTHS = [375, 430, 768, 1024, 1440, 1920];
export const HEIGHTS = { 375: 812, 430: 932, 768: 1024, 1024: 768, 1440: 900, 1920: 1080 };

const BUDGETS = {
  compare: {
    text: { percent: 0.5, threshold: 0.1 },
    layout: { percent: 0.5, threshold: 0.1 },
    // Measured: for three Lumé photos, Qubo and Next WebP encodes differ by at most 0.621 percent at this threshold.
    image: { percent: 0.7, threshold: 0.1 },
    box: 2,
    pageHeight: 4,
  },
  regress: {
    text: { percent: 0.05, threshold: 0.05 },
    layout: { percent: 0.05, threshold: 0.05 },
    image: { percent: 0.05, threshold: 0.05 },
    box: 0,
    pageHeight: 0,
  },
};

export class UsageError extends Error {}

const json = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});

export function devDomain() {
  return json(join(ROOT, ".qubo/dev.local.json")).sitesBaseDomain ?? json(join(ROOT, "dev.config.json")).sitesBaseDomain;
}

export const pageSlug = (path) => (path === "/" ? "home" : path.replace(/^\/|\/$/g, "").replace(/[^\w-]+/g, "_"));

export function targetNames() {
  return readdirSync(TARGETS).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
}

export function loadTarget(name) {
  const file = join(TARGETS, `${name}.json`);
  if (!name || !existsSync(file)) throw new UsageError(`unknown target "${name ?? ""}". Targets: ${targetNames().join(", ")}`);
  const t = JSON.parse(readFileSync(file, "utf8"));
  const budgets = {};
  for (const mode of ["compare", "regress"]) budgets[mode] = { ...BUDGETS[mode], ...t.budgets?.[mode] };
  return { widths: WIDTHS, masks: [], hide: [], prime: {}, accept: [], ...t, name, budgets, dir: join(OUT, name) };
}

/** A base is a URL, `{ "site": "<slug>" }` on the dev domain, or absent. Flag wins over env, env over JSON. */
export function baseUrl(target, side, flag) {
  const env = `QUBO_PARITY_${target.name.toUpperCase().replace(/\W/g, "_")}_${side.toUpperCase()}`;
  const value = flag ?? process.env[env] ?? target[side];
  if (!value) {
    throw new UsageError(
      side === "candidate"
        ? `no candidate configured for "${target.name}". Pass --candidate <url>, set ${env}, or set "candidate" in targets/${target.name}.json`
        : `no ${side} base configured for "${target.name}"`,
    );
  }
  return typeof value === "string" ? value.replace(/\/$/, "") : `https://${value.site}.${devDomain()}`;
}

/** Cartesian list of page and width, narrowed by --page and --width. */
export function jobs(target, { page, width } = {}) {
  const pages = target.pages.filter((p) => !page || p.path === page);
  const widths = target.widths.filter((w) => !width || w === Number(width));
  if (!pages.length) throw new UsageError(`"${target.name}" has no page ${page}. Pages: ${target.pages.map((p) => p.path).join(", ")}`);
  if (!widths.length) throw new UsageError(`"${target.name}" has no width ${width}. Widths: ${target.widths.join(", ")}`);
  return widths.flatMap((w) => pages.map((p) => ({ page: p, width: w, slug: pageSlug(p.path) })));
}
