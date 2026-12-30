#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, extname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { contextOptions, launch, prime } from "./lib/browser.mjs";
import { ROOT, UsageError, baseUrl, loadTarget, pageSlug } from "./lib/config.mjs";
import { initScript, signature, warm } from "./lib/inpage.mjs";
import { hoverStyles, inventory, readMeta, rememberMedia } from "./lib/inventory-page.mjs";

const USAGE = `node scripts/parity/inventory.mjs <target> [options]
  --page </path>     measure one page, then rebuild assets.json from what is on disk
  --skip-pages       only content and assets.json, from the page files on disk
  --source <dir>     repository of the live site, for content and asset files (or QUBO_INVENTORY_SOURCE)`;

const STILL = `*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}`;
// Visits must not count as visitors.
const TRACKERS = /googletagmanager\.com|google-analytics\.com|\/api\/client-log/;
const sha1 = (data) => createHash("sha1").update(data).digest("hex");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function writeJson(file, data) {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`);
}

const onSide = (list) => list.map((m) => (typeof m === "string" ? m : m.ref)).filter(Boolean);
const regionsOf = (def) => (def.regions ?? []).map((r) => ({ name: r.name, kind: r.kind, selector: r.ref ?? `#${r.name}` }));

async function openContext(browser, { target, base, width, override = {} }) {
  const context = await browser.newContext({ ...contextOptions(width), reducedMotion: "reduce" });
  await prime(context, base, { ...target.prime.ref, ...override });
  await context.addInitScript(initScript);
  await context.addInitScript(rememberMedia);
  await context.route(TRACKERS, (route) => route.abort());
  return context;
}

/** Waits for rest with the floating widgets out of the way: some of them pulse for ever. */
async function settle(page, floating) {
  const style = await page.addStyleTag({ content: floating.map((h) => `${h}{display:none!important}`).join("") });
  const rest = await still(page);
  await style.evaluate((el) => el.remove());
  return rest;
}

async function still(page) {
  for (let i = 0, same = 0, last = ""; i < 40; i++) {
    const now = await page.evaluate(signature);
    same = now === last ? same + 1 : 0;
    if (same >= 4) return true;
    last = now;
    await page.waitForTimeout(250);
  }
  return false;
}

async function openPage(context, url, { noScroll = false, net } = {}) {
  const page = await context.newPage();
  if (net) {
    page.on("request", (r) => {
      const { origin, pathname } = new URL(r.url());
      if (/^http/.test(origin) && origin !== new URL(url).origin) net.thirdParty.add(origin + (r.resourceType() === "script" ? pathname : ""));
    });
    page.on("response", (r) => {
      if (r.frame() !== page.mainFrame()) return;
      const type = r.request().resourceType();
      if (["image", "media", "font"].includes(type)) net.assets.set(r.url(), type);
      if (r.status() >= 400 && new URL(r.url()).origin === new URL(url).origin) net.broken.set(r.url(), r.status());
    });
  }
  const res = await page.goto(url, { waitUntil: "load", timeout: 120000 });
  if (!res.ok()) throw new Error(`${url} answered ${res.status()}`);
  await page.addStyleTag({ content: STILL });
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined);
  if (!noScroll) await page.evaluate(warm);
  return page;
}

/** Forced `:hover` on the element and its ancestors, as a real pointer would do. */
async function forcedHover(context, page, data) {
  const actions = [data.header, ...data.sections, ...data.floating, data.outside].flatMap((s) => s?.actions ?? []);
  if (!data.hoverCapable) {
    actions.forEach((a) => delete a.id);
    return [];
  }
  const cdp = await context.newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  await cdp.send("DOM.getDocument", { depth: 0 });
  for (const a of actions) {
    await page.evaluate(hoverStyles, { id: a.id });
    const nodes = [];
    for (let up = 0; up < 12; up++) {
      const { result } = await cdp.send("Runtime.evaluate", { expression: `(() => { let n = window.__quboActions[${a.id}]; for (let i = 0; i < ${up} && n; i++) n = n.parentElement; return n; })()` });
      if (!result.objectId) break;
      nodes.push((await cdp.send("DOM.requestNode", { objectId: result.objectId })).nodeId);
    }
    for (const nodeId of nodes) await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover"] });
    a.hover = await page.evaluate(hoverStyles, { id: a.id, diff: true });
    for (const nodeId of nodes) await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
  }
  await cdp.detach();
  return actions;
}

/** A real pointer, for hover effects written in script. Kept only where it adds to the CSS result. */
async function pointerHover(page, actions) {
  for (const a of actions) {
    const el = await page.evaluateHandle((id) => window.__quboActions[id], a.id);
    await el.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => undefined);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(120);
    const at = await el.evaluate((n) => {
      const r = n.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      return n.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    });
    if (!at) {
      a.pointerHover = "covered";
      continue;
    }
    await page.evaluate(hoverStyles, { id: a.id });
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(450);
    const real = await page.evaluate(hoverStyles, { id: a.id, diff: true });
    if (real && JSON.stringify(real) !== JSON.stringify(a.hover)) a.pointerHover = real;
  }
}

const STEPS = {
  wait: (page, ms) => page.waitForTimeout(ms),
  waitFor: (page, sel) => page.waitForSelector(sel, { timeout: 15000 }),
  click: (page, sel) => page.locator(sel).first().click(),
};

async function measure(context, { target, url, sections, steps = [], noScroll, pointer }) {
  const net = { thirdParty: new Set(), assets: new Map(), broken: new Map() };
  const page = await openPage(context, url, { noScroll, net });
  try {
    for (const step of steps) {
      const [[name, arg]] = Object.entries(step);
      await STEPS[name](page, arg);
    }
    const settled = await settle(page, onSide(target.hide));
    const data = await page.evaluate(inventory, { sections, floating: onSide(target.hide), masks: onSide(target.masks) });
    if (data.missing.length) throw new Error(`no element for ${data.missing.join(", ")}`);
    const meta = await page.evaluate(readMeta);
    const actions = await forcedHover(context, page, data);
    if (pointer) await pointerHover(page, actions);
    actions.forEach((a) => delete a.id);
    const { assets, links, ...rest } = data;
    const refs = new Map([...net.assets].map(([u, type]) => [u, type]));
    for (const a of assets) refs.set(a.url, a.role);
    return { meta, refs, links, broken: net.broken, view: { settled, ...rest, thirdParty: [...net.thirdParty].sort() } };
  } finally {
    await page.close();
  }
}

/** Measures `defs` into page files, one page at a time, one retry each. Returns the failures and every link seen. */
async function visit(browser, { target, base, defs, plugin, dir, log }) {
  const files = new Map();
  const failures = [];
  const links = new Set();
  const save = (def, key, width, r) => {
    const file = files.get(def.path) ?? { path: def.path, url: `${base}${def.path}`, capturedAt: new Date().toISOString(), meta: r.meta, views: {}, states: {}, assets: {}, broken: {} };
    files.set(def.path, file);
    const [group, name] = key;
    ((file[group][name] ??= {})[width] = r.view);
    for (const [u, role] of r.refs) file.assets[u] = role;
    for (const [u, status] of r.broken) file.broken[u] = status;
    r.links.forEach((l) => links.add(l));
    writeJson(join(dir, `${pageSlug(def.path)}.json`), file);
  };
  const attempt = async (label, run) => {
    for (let n = 1; ; n++) {
      try {
        const r = await run();
        const s = r.view;
        log(`  ${label}: ${s.sections.length} sections, ${s.sections.reduce((a, x) => a + x.texts.filter((t) => !t.hidden).length, 0)} texts${s.settled ? "" : ", STILL MOVING"}`);
        return r;
      } catch (e) {
        const message = e.message.split("\n")[0];
        log(`  ${label}: ${n === 1 ? "retry after" : "FAILED"} ${message}`);
        if (n === 2) {
          failures.push(`${label}: ${message}`);
          return null;
        }
      }
    }
  };
  const urlOf = (path, query) => `${base}${path}${query ? `?${query}` : ""}`;

  for (const [view, { paths, ...override }] of Object.entries({ necessary: {}, ...plugin.views })) {
    const pages = defs.filter((d) => !paths || paths.includes(d.path));
    if (!pages.length) continue;
    for (const width of target.widths) {
      const context = await openContext(browser, { target, base, width, override });
      for (const def of pages) {
        const r = await attempt(`${def.path} @${width} ${view}`, () => measure(context, { target, url: urlOf(def.path, def.query), sections: regionsOf(def), pointer: width === 1440 && view === "necessary" }));
        if (r) save(def, ["views", view], width, r);
      }
      await context.close();
    }
  }
  for (const state of plugin.states ?? []) {
    const def = defs.find((d) => d.path === state.path);
    if (!def) continue;
    for (const width of state.widths) {
      const context = await openContext(browser, { target, base, width, override: state.prime });
      const r = await attempt(`${state.path} @${width} state ${state.name}`, () => measure(context, { target, url: urlOf(state.path, state.query ?? def.query), sections: state.sections, steps: state.steps, noScroll: state.noScroll }));
      if (r) {
        const { sections, settled } = r.view;
        save(def, ["states", state.name], width, { ...r, view: { settled, sections } });
      }
      await context.close();
    }
  }
  return { failures, links };
}

/** Pages the site links to that the target does not list. They borrow the regions of a listed page in the same folder. */
async function discover({ target, base, links }) {
  const found = [];
  const parent = (p) => p.slice(0, p.lastIndexOf("/"));
  for (const path of links) {
    if (/\.\w+$/.test(path) || target.pages.some((p) => p.path === path)) continue;
    const res = await fetch(base + path, { redirect: "manual" });
    if (res.status !== 200 || !res.headers.get("content-type")?.includes("html")) continue;
    const like = target.pages.find((p) => parent(p.path) && parent(p.path) === parent(path));
    found.push({ path, regions: like?.regions ?? [] });
  }
  return found;
}

/** Texts in reading order over all widths, with the widths they show at. */
function pageTexts(file) {
  const sections = new Map();
  for (const [view, widths] of Object.entries(file.views)) {
    for (const [width, data] of Object.entries(widths)) {
      const parts = [data.header, ...data.sections, ...data.floating.map((f, i) => ({ ...f, name: `floating-${i + 1}` })), { name: "outside", ...data.outside }].filter(Boolean);
      for (const s of parts) {
        const known = sections.get(s.name) ?? { name: s.name, texts: [], links: new Map(), images: new Map() };
        sections.set(s.name, known);
        const count = new Map();
        let at = 0;
        for (const t of s.texts) {
          const same = `${t.tag}|${t.text}`;
          count.set(same, (count.get(same) ?? 0) + 1);
          const key = `${same}|${count.get(same)}`;
          let i = known.texts.findIndex((k) => k.key === key);
          if (i < 0) known.texts.splice((i = at), 0, { key, tag: t.tag, ...(t.heading && { heading: t.heading }), text: t.text, ...(t.random && { random: true }), shownAt: {} });
          at = i + 1;
          if (!t.hidden) (known.texts[i].shownAt[view] ??= []).push(Number(width));
        }
        for (const a of s.actions) known.links.set(`${a.label}|${a.href ?? ""}`, { label: a.label, ...(a.href && { href: a.href }) });
        for (const m of s.media) if (m.kind === "img") known.images.set(m.original, { src: sourcePath(m.original), alt: m.alt });
      }
    }
  }
  return {
    path: file.path,
    title: file.meta.title,
    description: file.meta.description,
    sections: [...sections.values()].map((s) => ({ name: s.name, texts: s.texts.map(({ key, ...t }) => t), links: [...s.links.values()], images: [...s.images.values()] })).filter((s) => s.texts.length || s.links.length || s.images.length),
    states: Object.fromEntries(Object.entries(file.states).map(([name, widths]) => [name, Object.values(widths).at(-1).sections.flatMap((s) => s.texts.filter((t) => !t.hidden).map(({ tag, text }) => ({ tag, text })))])),
  };
}

/** The original behind an image optimiser URL. */
function sourcePath(url) {
  const u = new URL(url, "http://x");
  return u.pathname === "/_next/image" ? u.searchParams.get("url") : url;
}

const KINDS = { image: /\.(png|jpe?g|webp|avif|gif)$/i, icon: /\.ico$/i, svg: /\.svg$/i, video: /\.(mp4|webm)$/i, font: /\.(ttf|otf|woff2?)$/i, document: /\.pdf$/i };
const kindOf = (path, role) => (role === "poster" ? "poster" : role === "icon" ? "icon" : (Object.entries(KINDS).find(([, re]) => re.test(path))?.[0] ?? null));

async function videoSize(browser, file) {
  const page = await browser.newPage();
  try {
    await page.goto(pathToFileURL(file).href);
    return await page.evaluate(async () => {
      const v = document.querySelector("video");
      for (let i = 0; i < 40 && !v.videoWidth && !v.error; i++) await new Promise((r) => setTimeout(r, 100));
      return v.videoWidth ? { width: v.videoWidth, height: v.videoHeight, duration: Math.round(v.duration * 100) / 100 } : null;
    });
  } catch {
    return null;
  } finally {
    await page.close();
  }
}

/** Width, height and duration from an MP4's `tkhd` and `mvhd` boxes, because the test browser has no H.264 decoder. */
function mp4Size(file) {
  const data = readFileSync(file);
  const out = {};
  const walk = (from, to) => {
    for (let p = from; p + 8 <= to; ) {
      let size = data.readUInt32BE(p);
      const name = data.toString("latin1", p + 4, p + 8);
      let head = 8;
      if (size === 1) [size, head] = [Number(data.readBigUInt64BE(p + 8)), 16];
      if (size === 0) size = to - p;
      if (size < head) return;
      if (name === "moov" || name === "trak") walk(p + head, p + size);
      if (name === "tkhd") {
        const [w, h] = [data.readUInt32BE(p + size - 8) / 65536, data.readUInt32BE(p + size - 4) / 65536];
        if (w && h) Object.assign(out, { width: w, height: h });
      }
      if (name === "mvhd") {
        const v1 = data[p + head] === 1;
        const scale = data.readUInt32BE(p + head + (v1 ? 20 : 12));
        const length = v1 ? Number(data.readBigUInt64BE(p + head + 24)) : data.readUInt32BE(p + head + 16);
        out.duration = Math.round((length / scale) * 100) / 100;
      }
      p += size;
    }
  };
  walk(0, data.length);
  return out.width ? out : null;
}

async function buildAssets(browser, { base, source, files, art, plugin, contentDir, log }) {
  const { imageSize } = createRequire(join(ROOT, "packages/storage/package.json"))("image-size");
  const refs = new Map();
  const add = (url, role, on) => {
    const src = sourcePath(url);
    const abs = new URL(src, base).href;
    const r = refs.get(abs) ?? { url: abs, role, usedOn: new Set() };
    if (["poster", "icon"].includes(role)) r.role = role;
    r.usedOn.add(on);
    refs.set(abs, r);
  };
  for (const f of files) {
    for (const [url, role] of Object.entries(f.assets)) add(url, role, f.path);
    for (const i of f.meta.icons) add(i.href, "icon", "head");
    for (const m of [...f.meta.og, ...f.meta.twitter]) if (/image$/.test(m.key)) add(m.value, "image", "head");
    for (const ld of f.meta.jsonLd) for (const u of [ld.image, ld.logo].flat()) if (typeof u === "string") add(u, "image", "head");
  }
  for (const icon of files[0].meta.icons.filter((i) => i.rel === "manifest")) {
    const manifest = await (await fetch(icon.href)).json();
    writeJson(join(contentDir, "manifest.json"), manifest);
    for (const i of [...(manifest.icons ?? []), ...(manifest.shortcuts ?? []).flatMap((s) => s.icons ?? [])]) add(i.src, "icon", "manifest");
  }
  for (const f of plugin.extraFiles ?? []) add(`/${relative("public", f)}`, "image", "required");

  const byHash = new Map(globSync("{public,fonts}/**/*.{ttf,otf,woff,woff2,png,jpg,svg}", { cwd: source }).map((f) => [sha1(readFileSync(join(source, f))), f]));
  const [assets, skipped] = [[], []];
  const describe = async (entry, abs) => {
    entry.bytes = statSync(abs).size;
    if (["image", "icon", "svg", "poster"].includes(entry.kind)) {
      const { width, height } = imageSize(readFileSync(abs));
      Object.assign(entry, { width, height });
    }
    if (entry.kind === "video") Object.assign(entry, (extname(abs) === ".mp4" && mp4Size(abs)) || (await videoSize(browser, abs)) || { width: null, height: null });
    return entry;
  };
  const movs = new Map();
  for (const r of [...refs.values()].sort((a, b) => a.url.localeCompare(b.url))) {
    const u = new URL(r.url);
    const path = decodeURIComponent(u.pathname);
    const usedOn = [...r.usedOn].sort();
    if (path.endsWith(".webmanifest")) continue;
    if (path.endsWith(".mov")) {
      movs.set(`public${path}`, usedOn);
      continue;
    }
    const kind = kindOf(path, r.role);
    const own = u.origin === new URL(base).origin;
    if (own && !path.startsWith("/_next/") && kind) {
      const file = `public${path}`;
      const head = await fetch(r.url, { method: "HEAD", headers: { "accept-encoding": "identity" } });
      if (!existsSync(join(source, file))) {
        skipped.push({ url: r.url, usedOn, reason: `not in the source repo, live site answers ${head.status}` });
        continue;
      }
      const entry = await describe({ url: r.url, kind, root: "source", file, usedOn }, join(source, file));
      const live = Number(head.headers.get("content-length")) || null;
      entry.live = head.ok ? (live === null ? "answers, size not sent" : live === entry.bytes ? "same size" : `differs, ${live} bytes`) : `answers ${head.status}`;
      assets.push(entry);
      continue;
    }
    if (own && !kind) {
      skipped.push({ url: r.url, usedOn, reason: "not a media file" });
      continue;
    }
    const res = await fetch(r.url, { headers: { "user-agent": "Mozilla/5.0 qubo-parity" } });
    if (!res.ok) {
      skipped.push({ url: r.url, usedOn, reason: `answers ${res.status}` });
      continue;
    }
    const data = Buffer.from(await res.arrayBuffer());
    const match = own && byHash.get(sha1(data));
    if (match) assets.push(await describe({ url: r.url, kind, root: "source", file: match, usedOn, live: "same content" }, join(source, match)));
    else if (own) skipped.push({ url: r.url, usedOn, reason: kind === "font" ? "Google font copied by next/font, no file in the source repo: pick the family by name" : "build output without a source file" });
    else if (!kind) skipped.push({ url: r.url, usedOn, reason: "third party request, not a media file" });
    else {
      const file = `external/${basename(path)}`;
      mkdirSync(join(contentDir, "external"), { recursive: true });
      writeFileSync(join(contentDir, file), data);
      assets.push(await describe({ url: r.url, kind, root: "content", file, usedOn, live: "copied from the third party URL" }, join(contentDir, file)));
    }
  }
  // A page that plays a .mov still needs a video: take the encodes and still that sit next to it.
  for (const [mov, usedOn] of movs) {
    for (const f of globSync(mov.replace(/mov$/, "{mp4,webm,png,jpg}"), { cwd: source })) {
      if (assets.some((a) => a.file === f)) continue;
      const kind = /(mp4|webm)$/.test(f) ? "video" : "poster";
      assets.push(await describe({ url: new URL(f.slice(7), `${base}/`).href, kind, root: "source", file: f, usedOn, replaces: mov, live: "not referenced, stands in for the .mov" }, join(source, f)));
    }
  }
  // Declared faces that no page happened to load still belong to the family.
  const declared = plugin.fontFiles?.(source) ?? [];
  for (const f of declared) {
    const known = assets.find((a) => a.file === f.file);
    if (known) Object.assign(known, { weight: f.weight, style: f.style });
    else assets.push(await describe({ url: null, kind: "font", root: "source", file: f.file, weight: f.weight, style: f.style, usedOn: [], live: "declared, not loaded by any page" }, join(source, f.file)));
  }
  for (const { file, ...about } of art) assets.push(await describe({ url: null, kind: "svg", root: "content", file, art: about, usedOn: [], live: "inline SVG, written out" }, join(contentDir, file)));
  for (const f of new Set([...movs.keys(), ...globSync("public/**/*.mov", { cwd: source })])) {
    const abs = join(source, f);
    skipped.push({ url: new URL(f.slice(7), `${base}/`).href, file: f, usedOn: movs.get(f) ?? [], bytes: existsSync(abs) ? statSync(abs).size : null, reason: "QuickTime original, too heavy and not played by every browser: use the mp4 or webm version" });
  }
  const used = new Set([...assets, ...skipped].map((a) => a.file));
  const unreferenced = globSync("public/**/*.*", { cwd: source }).filter((f) => !used.has(f) && !f.endsWith(".webmanifest")).sort();
  writeJson(join(contentDir, "assets.json"), { roots: { source, content: contentDir }, assets, skipped, unreferenced });
  log(`  assets: ${assets.length} listed, ${skipped.length} skipped, ${unreferenced.length} files in public/ that no page references`);
  return assets;
}

function summary(files, assets, contentDir, source) {
  const rows = files.map((f) => {
    const wide = f.views.necessary?.[1440] ?? Object.values(f.views.necessary ?? {})[0];
    const all = [wide.header, ...wide.sections, wide.outside].filter(Boolean);
    const mine = assets.filter((a) => a.usedOn.includes(f.path));
    return {
      page: f.path,
      widths: Object.keys(f.views.necessary).length,
      sections: wide.sections.length,
      "text nodes": all.reduce((n, s) => n + s.texts.filter((t) => !t.hidden).length, 0),
      actions: all.reduce((n, s) => n + s.actions.length, 0),
      transforms: all.reduce((n, s) => n + (s.transforms?.length ?? 0), 0),
      assets: mine.length,
      KB: Math.round(mine.reduce((n, a) => n + a.bytes, 0) / 1024),
      views: Object.keys(f.views).join("+"),
      states: Object.keys(f.states).join(" "),
    };
  });
  console.log("\nCounts at 1440, necessary consent. KB is the size of the original files the page uses.");
  console.table(rows);
  const missing = assets.filter((a) => !existsSync(join(a.root === "source" ? source : contentDir, a.file)));
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  console.log(`${rows.length} pages, ${sum("sections")} sections, ${sum("text nodes")} text nodes, ${assets.length} assets, ${assets.reduce((n, a) => n + a.bytes, 0)} bytes, ${missing.length} unresolved`);
  for (const f of files) for (const [url, status] of Object.entries(f.broken)) console.log(`  broken on ${f.path}: ${status} ${url}`);
  return missing.length;
}

async function main() {
  const { values: opt, positionals } = parseArgs({ allowPositionals: true, options: { page: { type: "string" }, "skip-pages": { type: "boolean" }, source: { type: "string" }, help: { type: "boolean" } } });
  if (opt.help || positionals.length !== 1) throw new UsageError(USAGE);
  const target = loadTarget(positionals[0]);
  const base = baseUrl(target, "ref");
  const pluginFile = join(ROOT, `scripts/parity/lib/inventory-${target.name}.mjs`);
  const plugin = existsSync(pluginFile) ? await import(pathToFileURL(pluginFile).href) : {};
  const source = opt.source ?? process.env.QUBO_INVENTORY_SOURCE;
  if (source && !existsSync(source)) throw new UsageError(`no such directory: ${source}`);
  const [dir, contentDir] = ["inventory", "content"].map((d) => join(ROOT, ".private", target.name, d));
  const log = console.log;
  const browser = await launch();
  const failures = [];
  try {
    if (!opt["skip-pages"]) {
      log(`${target.name}: measuring ${base}`);
      const known = opt.page ? target.pages.filter((p) => p.path === opt.page) : target.pages;
      if (!opt.page) rmSync(dir, { recursive: true, force: true });
      let links = new Set([opt.page].filter(Boolean));
      if (known.length) {
        const r = await visit(browser, { target, base, defs: known, plugin, dir, log });
        failures.push(...r.failures);
        if (!opt.page) links = r.links;
      }
      const more = await discover({ target, base, links });
      if (more.length) failures.push(...(await visit(browser, { target, base, defs: more, plugin, dir, log })).failures);
      if (!known.length && !more.length) throw new UsageError(`${base} has no page ${opt.page}`);
    }
    if (!existsSync(dir)) throw new UsageError("no page files on disk, run without --skip-pages first");
    const files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => readJson(join(dir, f)));
    files.sort((a, b) => a.path.localeCompare(b.path));
    rmSync(join(contentDir, "pages"), { recursive: true, force: true });
    for (const f of files) writeJson(join(contentDir, "pages", `${pageSlug(f.path)}.json`), pageTexts(f));
    if (!source) {
      log("  no --source: content and assets.json skipped");
      return failures.length ? 1 : 0;
    }
    const context = await openContext(browser, { target, base, width: 1440 });
    const art = (await plugin.content?.({ base, source, out: contentDir, log, open: (path) => openPage(context, base + path) })) ?? [];
    await context.close();
    const assets = await buildAssets(browser, { base, source, files, art, plugin, contentDir, log });
    const unresolved = summary(files, assets, contentDir, source);
    failures.forEach((f) => log(`  FAILED ${f}`));
    return failures.length || unresolved ? 1 : 0;
  } finally {
    await browser.close();
  }
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(e instanceof UsageError ? e.message : e);
  process.exitCode = 2;
}
