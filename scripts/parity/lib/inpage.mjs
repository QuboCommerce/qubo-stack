// Functions here are serialised into the page, so each one is self-contained.

/** Runs before page scripts: seeded randomness, inert video playback, no slow timers (a gallery stays
 *  on its first slide), and a switch that stops the rest. */
export function initScript() {
  let seed = 1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  window.__quboParityTimeout = window.setTimeout.bind(window);
  for (const name of ["setTimeout", "setInterval", "requestAnimationFrame"]) {
    const native = window[name].bind(window);
    window[name] = (fn, ...rest) => {
      const slow = rest[0] >= 3000;
      return native(typeof fn === "function" ? (...a) => (slow || window.__quboParityFrozen ? undefined : fn(...a)) : fn, ...rest);
    };
  }
}

/** Scrolls the page once so lazy images and in-view effects fire, then waits for images and fonts. */
export async function warm() {
  const wait = (ms) => new Promise((r) => window.__quboParityTimeout(r, ms));
  for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(innerHeight * 0.7)) {
    scrollTo(0, y);
    await wait(80);
  }
  scrollTo(0, 0);
  for (const v of document.querySelectorAll("video")) {
    v.pause();
    v.autoplay = false;
    if (v.poster) {
      v.removeAttribute("src");
      v.querySelectorAll("source").forEach((s) => s.remove());
      v.load();
    } else v.currentTime = 0;
  }
  const images = [...document.images].filter((i) => i.checkVisibility());
  await Promise.race([
    Promise.all([document.fonts.ready, ...images.map((i) => ((i.loading = "eager"), i.decode().catch(() => undefined)))]),
    wait(15000),
  ]);
}

/** A string that changes while anything on the page still moves or fades. */
export function signature() {
  let hash = 0;
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    const s = `${r.x.toFixed(1)},${r.y.toFixed(1)},${r.width.toFixed(1)},${r.height.toFixed(1)},${r.width ? getComputedStyle(el).opacity : ""}`;
    for (let i = 0; i < s.length; i++) hash = (Math.imul(hash, 31) + s.charCodeAt(i)) | 0;
  }
  return `${document.documentElement.scrollHeight}:${hash}`;
}

/** Geometry of every region and heading, line maps, fonts in use. */
export function measure({ regions, auto, masks, hide }) {
  const round = (n) => Math.round(n * 100) / 100;
  const skip = [...masks, ...hide].join(",") || "qb-none";
  const box = (el) => {
    let r = el.getBoundingClientRect();
    if (getComputedStyle(el).display === "contents") {
      const kids = [...el.children].map(box).filter((k) => k.width && k.height);
      if (kids.length) {
        const x = Math.min(...kids.map((k) => k.x));
        const y = Math.min(...kids.map((k) => k.y));
        r = { x, y, width: Math.max(...kids.map((k) => k.x + k.width)) - x, height: Math.max(...kids.map((k) => k.y + k.height)) - y };
        return r;
      }
    }
    return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
  };
  const found = [];
  if (auto) {
    const seen = new Set();
    [...document.querySelectorAll(auto)].filter((el) => !el.parentElement?.closest(auto)).forEach((el, i) => {
      let name = el.id || `section-${i + 1}`;
      if (seen.has(name)) name += `-${i + 1}`;
      seen.add(name);
      found.push({ name, kind: "layout", el, b: box(el) });
    });
  }
  const missing = [];
  for (const r of regions) {
    const hit = [...document.querySelectorAll(r.selector)].map((el) => ({ el, b: box(el) })).find(({ b }) => b.width && b.height);
    if (hit) found.push({ name: r.name, kind: r.kind, ...hit });
    else missing.push(r.name);
  }
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && !el.closest(skip) && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const family = (cs) => cs.fontFamily.split(",")[0].trim().replace(/^["']|["']$/g, "");
  const textNodes = (el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const out = [];
    while (walk.nextNode()) if (walk.currentNode.data.trim()) out.push(walk.currentNode);
    return out;
  };
  // Characters, not words, so a hyphenated word or a word split over spans lands on the right line.
  const lines = (el) => {
    const out = [];
    let last = null;
    for (const node of textNodes(el)) {
      if (!node.parentElement.checkVisibility({ visibilityProperty: true })) continue;
      const transform = getComputedStyle(node.parentElement).textTransform;
      const text = transform === "uppercase" ? node.data.toUpperCase() : transform === "lowercase" ? node.data.toLowerCase() : node.data;
      const same = text.length === node.data.length ? text : node.data;
      for (let i = 0; i < same.length; i++) {
        if (/\s/.test(same[i])) {
          if (last) last.text += " ";
          continue;
        }
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getClientRects()[0];
        if (!r || !r.width) {
          if (last) last.text += same[i];
          continue;
        }
        const mid = r.y + r.height / 2;
        if (!last || Math.abs(mid - last.mid) > 0.35 * Math.min(r.height, last.height)) out.push((last = { text: "", mid, height: r.height }));
        last.text += same[i];
        last.mid = mid;
        last.height = r.height;
      }
    }
    return out.map((l) => l.text.replace(/\s+/g, " ").trim());
  };
  const regionOf = (el) => found.filter((r) => r.el.contains(el)).at(-1)?.name ?? "page";
  const hero = found.filter((r) => r.name.startsWith("hero")).flatMap((r) => [...r.el.querySelectorAll("p")]);
  const marked = [...new Set([...document.querySelectorAll("h1,h2,h3,h4,[data-parity-lines]"), ...hero])].filter(visible);
  const texts = marked.map((el) => {
    const cs = getComputedStyle(textNodes(el)[0]?.parentElement ?? el);
    return {
      region: regionOf(el),
      tag: el.tagName.toLowerCase(),
      heading: /^H[1-4]$/.test(el.tagName),
      lines: lines(el),
      font: { family: family(cs).toLowerCase().replace(/[^a-z0-9]/g, ""), size: round(parseFloat(cs.fontSize)), weight: cs.fontWeight, style: cs.fontStyle },
    };
  });
  const loaded = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/^["']|["']$/g, "")));
  const used = new Set(textNodes(document.body).map((n) => n.parentElement).filter((el) => !el.closest("script,style,noscript,template") && visible(el)).map((el) => family(getComputedStyle(el))));
  return {
    height: document.documentElement.scrollHeight,
    missing,
    regions: found.map(({ name, kind, el, b }) => {
      const cs = getComputedStyle(el);
      return {
        name,
        kind,
        box: { x: round(b.x), y: round(b.y), width: round(b.width), height: round(b.height) },
        radii: ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => cs[`border${c}Radius`]),
      };
    }),
    texts: texts.filter((t) => t.lines.length),
    fonts: { used: [...used].sort(), system: [...used].filter((f) => !loaded.has(f)).sort() },
    broken: [...document.images].filter((i) => i.checkVisibility() && i.complete && !i.naturalWidth && i.currentSrc).map((i) => i.currentSrc),
  };
}
