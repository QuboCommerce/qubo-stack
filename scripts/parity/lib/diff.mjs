import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const readJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const read = (dir, slug, width) => {
  const f = join(dir, slug, `${width}`);
  if (!existsSync(`${f}.json`)) return null;
  return { ...readJson(`${f}.json`), texts: readJson(`${f}.lines.json`), png: PNG.sync.read(readFileSync(`${f}.png`)) };
};

function crop(side, box, w, h) {
  const out = new PNG({ width: w, height: h });
  const x = Math.max(0, Math.round(box.x * side.scale));
  const y = Math.max(0, Math.round(box.y * side.scale));
  const cw = Math.min(w, side.png.width - x, Math.round(box.width * side.scale));
  const ch = Math.min(h, side.png.height - y, Math.round(box.height * side.scale));
  if (cw > 0 && ch > 0) PNG.bitblt(side.png, out, x, y, cw, ch, 0, 0);
  return out;
}

const radius = (value) => value.split(" ").map((v) => Math.min(parseFloat(v), 9999));
const sameRadii = (a, b, tol) => a.every((v, i) => {
  const [x, y] = [radius(v), radius(b[i])];
  return x.length === y.length && v.endsWith("%") === b[i].endsWith("%") && x.every((n, k) => Math.abs(n - y[k]) <= tol);
});

/** Pairs text by content; repeated texts pair in document order. */
function pairTexts(ref, cand) {
  const key = (t) => t.lines.join("").replace(/\s+/g, "");
  const pool = new Map();
  for (const t of cand) pool.set(key(t), [...(pool.get(key(t)) ?? []), t]);
  const pairs = ref.map((r) => [r, pool.get(key(r))?.shift()]);
  return { pairs, extra: [...pool.values()].flat() };
}

/** Diffs one page at one width. Issues carry a region name, or "page". */
export function diffPage({ refDir, candDir, outDir, slug, width, budgets, accept = [], fontAliases = {}, path, strict }) {
  const ref = read(refDir, slug, width);
  const cand = read(candDir, slug, width);
  const result = { path, slug, width, regions: [], issues: [], lines: [] };
  const issue = (region, type, message) => result.issues.push({ region, type, message });
  if (!ref || !cand) {
    issue("page", "capture", ref ? "no candidate capture" : "no reference capture");
    return finish(result, accept);
  }
  result.heights = [ref.height, cand.height];
  if (Math.abs(ref.height - cand.height) > budgets.pageHeight) issue("page", "geometry", `page height ${ref.height} became ${cand.height}`);

  const dir = join(outDir, "img", slug, String(width));
  for (const [index, r] of ref.regions.entries()) {
    const c = cand.regions.find((x) => x.name === r.name);
    if (!c) {
      issue(r.name, "geometry", "region not found on the candidate");
      result.regions.push({ name: r.name, index, kind: r.kind, percent: 100 });
      continue;
    }
    for (const k of ["x", "width", "height"]) {
      if (Math.abs(r.box[k] - c.box[k]) > budgets.box) issue(r.name, "geometry", `${k} ${r.box[k]} became ${c.box[k]}`);
    }
    if (!sameRadii(r.radii, c.radii, strict ? 0 : 0.5)) issue(r.name, "geometry", `corner radii ${r.radii.join(" ")} became ${c.radii.join(" ")}`);

    // Inside the box tolerance the overlap is compared; beyond it the size difference counts as pixels too.
    const px = (b, k) => Math.max(1, Math.round(b[k] * ref.scale));
    const size = (k) => {
      const [a, b] = [px(r.box, k), px(c.box, k)];
      return Math.abs(a - b) <= budgets.box * ref.scale ? Math.min(a, b) : Math.max(a, b);
    };
    const [w, h] = [size("width"), size("height")];
    const [a, b, d] = [crop(ref, r.box, w, h), crop(cand, c.box, w, h), new PNG({ width: w, height: h })];
    const { percent: limit, threshold } = budgets[r.kind];
    const pixels = pixelmatch(a.data, b.data, d.data, w, h, { threshold });
    const percent = (pixels / (w * h)) * 100;
    if (percent > limit) issue(r.name, "pixels", `${percent.toFixed(3)} percent of pixels differ, budget ${limit}`);
    const entry = { name: r.name, index, kind: r.kind, percent, limit };
    if (!strict || pixels || result.issues.some((i) => i.region === r.name)) {
      mkdirSync(dir, { recursive: true });
      entry.images = [["ref", a], ["candidate", b], ["diff", d]].map(([side, png]) => {
        const file = `${r.name}.${side}.png`;
        writeFileSync(join(dir, file), PNG.sync.write(png, { deflateLevel: 3 }));
        return `img/${slug}/${width}/${file}`;
      });
    }
    result.regions.push(entry);
  }
  for (const c of cand.regions) if (strict && !ref.regions.some((r) => r.name === c.name)) issue(c.name, "geometry", "region is new");

  const { pairs, extra } = pairTexts(ref.texts, cand.texts);
  for (const [r, c] of pairs) {
    const label = `${r.tag} "${r.lines.join(" ").slice(0, 60)}"`;
    if (!c) {
      issue(r.region, "lines", `${label} is missing or its text changed`);
      result.lines.push({ region: r.region, ref: r.lines, cand: null });
      continue;
    }
    if (r.lines.join("\n") !== c.lines.join("\n")) {
      issue(r.region, "lines", `${label} breaks differently`);
      result.lines.push({ region: r.region, ref: r.lines, cand: c.lines });
    }
    if (!r.heading) continue;
    const font = { ...r.font, family: fontAliases[r.font.family] ?? r.font.family };
    for (const k of ["family", "size", "weight", "style"]) {
      const same = k === "size" ? Math.abs(r.font.size - c.font.size) <= (strict ? 0 : 0.1) : font[k] === c.font[k];
      if (!same) issue(r.region, "geometry", `${label} font ${k} ${r.font[k]} became ${c.font[k]}`);
    }
  }
  if (strict) for (const t of extra) issue(t.region, "lines", `${t.tag} "${t.lines.join(" ").slice(0, 60)}" is new`);
  return finish(result, accept);
}

function finish(result, accept) {
  for (const i of result.issues) {
    const index = result.regions.find((r) => r.name === i.region)?.index;
    i.accepted = accept.find(
      (a) => a.page === result.path && (a.width === undefined || a.width === result.width) && (a.type === undefined || a.type === i.type) && (a.section === i.region || (index !== undefined && a.section === index)),
    );
  }
  result.pass = result.issues.every((i) => i.accepted);
  result.worst = Math.max(0, ...result.regions.map((r) => r.percent));
  return result;
}
