// Functions here are serialised into the page, so each one is self-contained.

/** Runs before page scripts. The harness strips video sources before measuring, so they are noted as they appear. */
export function rememberMedia() {
  const seen = (window.__quboMedia = new Map());
  const note = (video) => {
    const m = seen.get(video) ?? { sources: [], poster: null, flags: null };
    seen.set(video, m);
    const add = (src, type, media) => {
      if (src && !m.sources.some((s) => s.src === src)) m.sources.push({ src, ...(type && { type }), ...(media && { media }) });
    };
    add(video.src);
    for (const s of video.querySelectorAll("source")) add(s.src, s.type, s.media);
    if (video.poster) m.poster = video.poster;
    m.flags ??= { autoplay: video.autoplay, loop: video.loop, muted: video.muted || video.defaultMuted, controls: video.controls, playsInline: video.playsInline, preload: video.preload };
  };
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    const own = node.closest("video");
    if (own) note(own);
    else node.querySelectorAll("video").forEach(note);
  };
  new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === "attributes") scan(r.target);
      else r.addedNodes.forEach(scan);
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "poster"] });
}

/** Head metadata, once per page. */
export function readMeta() {
  const attr = (sel, name) => document.querySelector(sel)?.getAttribute(name) ?? null;
  const metas = [...document.querySelectorAll("meta[name],meta[property]")].map((m) => [m.getAttribute("property") ?? m.name, m.content]);
  const starting = (p) => metas.filter(([k]) => k.startsWith(p)).map(([key, value]) => ({ key, value }));
  return {
    lang: document.documentElement.lang,
    title: document.title,
    description: attr("meta[name=description]", "content"),
    canonical: attr("link[rel=canonical]", "href"),
    robots: attr("meta[name=robots]", "content"),
    keywords: attr("meta[name=keywords]", "content"),
    themeColor: attr("meta[name=theme-color]", "content"),
    alternates: [...document.querySelectorAll("link[rel=alternate]")].map((l) => ({ hreflang: l.hreflang, href: l.href })),
    og: starting("og:"),
    twitter: starting("twitter:"),
    icons: [...document.querySelectorAll("link[rel~=icon],link[rel^=apple-touch],link[rel=mask-icon],link[rel=manifest]")].map((l) => ({ rel: l.rel, href: l.href, sizes: l.getAttribute("sizes"), color: l.getAttribute("color") })),
    jsonLd: [...document.querySelectorAll("script[type='application/ld+json']")].map((s) => {
      try {
        return JSON.parse(s.textContent);
      } catch {
        return s.textContent;
      }
    }),
  };
}

/** Everything the page paints, per section. `sections` are `{name, selector}`; `floating` are selectors. */
export function inventory({ sections, floating, masks }) {
  const round = (n) => Math.round(n * 100) / 100;
  const rect = (r) => ({ x: round(r.x + scrollX), y: round(r.y + scrollY), width: round(r.width), height: round(r.height) });
  const box = (el) => rect(el.getBoundingClientRect());
  const clear = (v) => !v || v === "none" || v === "normal" || v === "auto" || v === "0px" || v === "rgba(0, 0, 0, 0)";
  const pick = (cs, map) => Object.fromEntries(Object.entries(map).map(([k, p]) => [k, cs[p]]).filter(([, v]) => !clear(v)));
  const corners = (cs) => ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => cs[`border${c}Radius`]);
  const sides = (cs, p, s = "") => ["Top", "Right", "Bottom", "Left"].map((e) => cs[`${p}${e}${s}`]);
  const some = (list) => list.some((v) => parseFloat(v));
  const maskSel = masks.join(",") || "qb-none";
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && shown(el);
  };

  const pathFrom = (el, root) => {
    const out = [];
    for (let n = el; n && n !== root && n !== document.documentElement; n = n.parentElement) {
      const same = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n.tagName) : [n];
      out.unshift(`${n.tagName.toLowerCase()}${same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ""}`);
    }
    return out.join(" > ") || ":scope";
  };

  /** Computed box paint, defaults left out. */
  const paint = (cs) => {
    const p = pick(cs, {
      backgroundColor: "backgroundColor",
      backgroundImage: "backgroundImage",
      boxShadow: "boxShadow",
      filter: "filter",
      backdropFilter: "backdropFilter",
      mask: "maskImage",
      clipPath: "clipPath",
    });
    if (p.backgroundImage) Object.assign(p, pick(cs, { backgroundSize: "backgroundSize", backgroundPosition: "backgroundPosition", backgroundRepeat: "backgroundRepeat", backgroundBlendMode: "backgroundBlendMode", backgroundClip: "backgroundClip" }));
    const widths = sides(cs, "border", "Width");
    if (some(widths)) p.border = { widths, styles: sides(cs, "border", "Style"), colors: sides(cs, "border", "Color") };
    return p;
  };
  const frame = (cs) => ({
    ...(some(corners(cs)) && { radii: corners(cs) }),
    ...(some(sides(cs, "padding")) && { padding: sides(cs, "padding") }),
    ...(some(sides(cs, "margin")) && { margin: sides(cs, "margin") }),
    ...(cs.opacity !== "1" && { opacity: cs.opacity }),
    ...(cs.mixBlendMode !== "normal" && { mixBlendMode: cs.mixBlendMode }),
    ...(cs.overflow !== "visible" && { overflow: cs.overflow }),
    ...(cs.position !== "static" && { position: cs.position, inset: [cs.top, cs.right, cs.bottom, cs.left], zIndex: cs.zIndex }),
    ...pick(cs, { maxWidth: "maxWidth", minHeight: "minHeight" }),
  });
  const layout = (cs) => {
    if (!/flex|grid/.test(cs.display)) return null;
    const base = { display: cs.display, ...pick(cs, { rowGap: "rowGap", columnGap: "columnGap", alignItems: "alignItems", justifyContent: "justifyContent" }) };
    return cs.display.includes("grid") ? { ...base, columns: cs.gridTemplateColumns, rows: cs.gridTemplateRows } : { ...base, direction: cs.flexDirection, wrap: cs.flexWrap };
  };
  const pseudo = (el) =>
    ["::before", "::after"].flatMap((which) => {
      const cs = getComputedStyle(el, which);
      if (cs.content === "none" || cs.content === "normal" || cs.display === "none") return [];
      const p = paint(cs);
      const text = cs.content.replace(/^"|"$/g, "");
      return Object.keys(p).length || text ? [{ pseudo: which, ...(text && { content: text }), size: [cs.width, cs.height], ...p, ...frame(cs), ...(cs.transform !== "none" && { transform: cs.transform }) }] : [];
    });

  /** The independent transform properties and `transform` combined, about the element's own origin. */
  const transformOf = (el) => {
    const cs = getComputedStyle(el);
    if (clear(cs.transform) && clear(cs.translate) && clear(cs.scale) && clear(cs.rotate)) return null;
    const m = new DOMMatrix();
    if (!clear(cs.translate)) {
      const [x, y = "0", z = "0"] = cs.translate.match(/calc\([^)]*\)|\S+/g);
      const px = (v, size) => (v.startsWith("calc") ? [...v.matchAll(/([+-]?)\s*([\d.-]+)(%|px)/g)].reduce((a, [, s, n, u]) => a + (s === "-" ? -1 : 1) * (u === "%" ? (n / 100) * size : +n), 0) : v.endsWith("%") ? (parseFloat(v) / 100) * size : parseFloat(v));
      m.translateSelf(px(x, el.offsetWidth ?? 0), px(y, el.offsetHeight ?? 0), px(z, 0));
    }
    if (!clear(cs.rotate)) {
      const parts = cs.rotate.split(" ");
      const deg = parseFloat(parts.at(-1));
      const axis = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[parts[0]] ?? (parts.length === 4 ? parts.slice(0, 3).map(Number) : [0, 0, 1]);
      m.rotateAxisAngleSelf(...axis, deg);
    }
    if (!clear(cs.scale)) {
      const [x, y = x, z = 1] = cs.scale.split(" ").map(Number);
      m.scaleSelf(x, y, z);
    }
    if (!clear(cs.transform)) m.multiplySelf(new DOMMatrix(cs.transform));
    if (m.isIdentity) return null;
    const col = (a, b, c) => Math.hypot(a, b, c);
    const deg = (r) => round((r * 180) / Math.PI);
    const three = !m.is2D;
    const sx = col(m.m11, m.m12, m.m13);
    const det = m.m11 * m.m22 - m.m12 * m.m21;
    const sy = three ? col(m.m21, m.m22, m.m23) : sx ? det / sx : 0;
    const sz = col(m.m31, m.m32, m.m33);
    return {
      translate: { x: round(m.m41), y: round(m.m42), ...(three && { z: round(m.m43) }) },
      scale: { x: round(sx), y: round(sy), ...(three && { z: round(sz) }) },
      rotate: three ? { x: deg(Math.atan2(m.m23 / sy, m.m33 / sz)), y: deg(Math.asin(Math.max(-1, Math.min(1, -m.m13 / sx)))), z: deg(Math.atan2(m.m12, m.m11)) } : deg(Math.atan2(m.m12, m.m11)),
      matrix: m.toString(),
      origin: cs.transformOrigin,
      size: [el.offsetWidth ?? null, el.offsetHeight ?? null],
      css: pick(cs, { transform: "transform", translate: "translate", scale: "scale", rotate: "rotate", perspective: "perspective" }),
      ...(el.parentElement && getComputedStyle(el.parentElement).perspective !== "none" && { parentPerspective: getComputedStyle(el.parentElement).perspective }),
    };
  };

  const type = (cs) => ({
    family: cs.fontFamily,
    size: cs.fontSize,
    weight: cs.fontWeight,
    style: cs.fontStyle,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    color: cs.color,
    align: cs.textAlign,
    ...pick(cs, { textShadow: "textShadow", transform: "textTransform" }),
    ...(cs.textDecorationLine !== "none" && { decoration: `${cs.textDecorationLine} ${cs.textDecorationThickness} ${cs.textDecorationColor}`, underlineOffset: cs.textUnderlineOffset }),
    ...(cs.textWrap !== "wrap" && { wrap: cs.textWrap }),
  });

  const lineMap = (nodes) => {
    const out = [];
    let last = null;
    for (const node of nodes) {
      if (node.nodeType !== 3 || !node.parentElement.checkVisibility({ visibilityProperty: true })) continue;
      for (let i = 0; i < node.data.length; i++) {
        const c = node.data[i];
        if (/\s/.test(c)) {
          if (last) last.text += " ";
          continue;
        }
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getClientRects()[0];
        if (!r?.width) {
          if (last) last.text += c;
          continue;
        }
        const mid = r.y + r.height / 2;
        if (!last || Math.abs(mid - last.mid) > 0.35 * Math.min(r.height, last.height)) out.push((last = { text: "" }));
        last.text += c;
        last.mid = mid;
        last.height = r.height;
      }
    }
    return out.map((l) => l.text.replace(/\s+/g, " ").trim());
  };

  const tidy = (s) => s.replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
  /** Text nodes grouped by the closest element that is a box of its own, `<br>` kept as a newline. */
  const textsIn = (root, mine) => {
    const groups = new Map();
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (n.nodeType === 1 ? n.tagName !== "BR" : !n.data.trim() && !/ /.test(n.data)) continue;
      let el = n.parentElement;
      if (!el || el.closest("script,style,noscript,template,svg,iframe") || !mine(el)) continue;
      while (el !== root && ["inline", "contents"].includes(getComputedStyle(el).display)) el = el.parentElement;
      groups.set(el, [...(groups.get(el) ?? []), n]);
    }
    return [...groups].flatMap(([el, nodes]) => {
      const text = tidy(nodes.map((n) => (n.nodeType === 1 ? "\n" : n.data.replace(/\s+/g, " "))).join(""));
      if (!text) return [];
      const first = nodes.find((n) => n.nodeType === 3 && n.data.trim()).parentElement;
      const base = { tag: el.tagName.toLowerCase(), path: pathFrom(el, root), text, ...(el.closest(maskSel) && { random: true }) };
      const heading = first.closest("h1,h2,h3,h4,h5,h6");
      if (heading && heading !== el && root.contains(heading)) base.heading = heading.tagName.toLowerCase();
      if (!visible(first) || !visible(el)) return [{ ...base, hidden: true }];
      const cs = getComputedStyle(el);
      const range = document.createRange();
      range.setStartBefore(nodes[0]);
      range.setEndAfter(nodes.at(-1));
      const own = JSON.stringify(type(getComputedStyle(first)));
      const inline = nodes.filter((n) => n.nodeType === 3 && n.data.trim());
      const mixed = inline.some((n) => JSON.stringify(type(getComputedStyle(n.parentElement))) !== own || n.parentElement.closest("a") !== first.closest("a"));
      return [
        {
          ...base,
          lines: lineMap(nodes),
          font: type(getComputedStyle(first)),
          box: box(el),
          textBox: rect(range.getBoundingClientRect()),
          ...pick(cs, { maxWidth: "maxWidth" }),
          ...(some(sides(cs, "margin")) && { margin: sides(cs, "margin") }),
          ...(mixed && { runs: inline.map((n) => ({ text: n.data.replace(/\s+/g, " "), tag: n.parentElement.tagName.toLowerCase(), href: n.parentElement.closest("a")?.getAttribute("href") ?? undefined, font: type(getComputedStyle(n.parentElement)) })) }),
        },
      ];
    });
  };

  const mediaIn = (root, mine) =>
    [...root.querySelectorAll("img,video,iframe,svg,canvas")].filter((el) => mine(el) && !el.parentElement.closest("svg") && visible(el)).map((el) => {
      const cs = getComputedStyle(el);
      const kind = el.tagName.toLowerCase();
      const clip = [];
      for (let n = el.parentElement; n && n !== root; n = n.parentElement) {
        const p = getComputedStyle(n);
        if (p.overflow !== "visible" && some(corners(p))) clip.push(corners(p));
      }
      const common = {
        kind,
        path: pathFrom(el, root),
        box: box(el),
        size: [el.offsetWidth ?? null, el.offsetHeight ?? null],
        ...frame(cs),
        ...(clip.length && { clippedBy: clip[0] }),
        transform: transformOf(el),
        ...(el.closest(maskSel) && kind !== "iframe" && kind !== "video" && { random: true }),
        ...pick(cs, { filter: "filter", boxShadow: "boxShadow" }),
      };
      if (kind === "img") return { ...common, src: el.currentSrc || el.src, original: el.getAttribute("src"), alt: el.alt, natural: [el.naturalWidth, el.naturalHeight], objectFit: cs.objectFit, objectPosition: cs.objectPosition, sizes: el.sizes || undefined };
      if (kind === "video") return { ...common, ...window.__quboMedia?.get(el), natural: el.videoWidth ? [el.videoWidth, el.videoHeight] : null, objectFit: cs.objectFit, objectPosition: cs.objectPosition };
      if (kind === "iframe") return { ...common, src: el.src, title: el.title, allow: el.allow, sandbox: el.getAttribute("sandbox"), loading: el.loading };
      if (kind === "canvas") return common;
      const icon = [...el.classList].find((c) => c.startsWith("lucide-"))?.slice(7);
      const shapes = [...el.querySelectorAll("path,circle,rect,line,polyline,polygon,ellipse")];
      return { ...common, ...(icon ? { icon } : { shapes: shapes.length, fills: [...new Set(shapes.map((s) => getComputedStyle(s).fill))], d: shapes[0]?.getAttribute("d")?.slice(0, 60) }), viewBox: el.getAttribute("viewBox"), preserveAspectRatio: el.getAttribute("preserveAspectRatio") ?? undefined, color: cs.color, stroke: el.getAttribute("stroke") ?? undefined };
    });

  const actionsIn = (root, mine) =>
    [root, ...root.querySelectorAll("*")].filter((el) => el.matches("a[href],button,[role=button],summary") && mine(el) && visible(el)).map((el) => {
      const cs = getComputedStyle(el);
      const label = tidy(el.innerText ?? "").replace(/\n+/g, " ");
      const id = window.__quboActions.push(el) - 1;
      return {
        id,
        tag: el.tagName.toLowerCase(),
        path: pathFrom(el, root),
        label: label || el.getAttribute("aria-label") || el.title || el.querySelector("img")?.alt || "",
        ...(el.getAttribute("aria-label") && { ariaLabel: el.getAttribute("aria-label") }),
        ...(el.matches("a") && { href: el.getAttribute("href"), target: el.target || undefined, rel: el.rel || undefined }),
        ...(el.disabled && { disabled: true }),
        ...(el.parentElement.closest("a[href],button") && { insideAction: true }),
        box: box(el),
        style: { ...type(cs), ...paint(cs), ...frame(cs), ...layout(cs), cursor: cs.cursor },
        ...(pseudo(el).length && { pseudo: pseudo(el) }),
      };
    });

  const describe = (root, mine = () => true) => {
    const cs = getComputedStyle(root);
    const all = [...root.querySelectorAll("*")].filter((el) => mine(el) && !el.closest("svg") && visible(el));
    return {
      box: box(root),
      style: { ...paint(cs), ...frame(cs), ...layout(cs), padding: sides(cs, "padding"), margin: sides(cs, "margin"), radii: corners(cs) },
      ...(pseudo(root).length && { pseudo: pseudo(root) }),
      texts: textsIn(root, mine),
      media: mediaIn(root, mine),
      actions: actionsIn(root, mine),
      fields: all.filter((el) => el.matches("input,textarea,select")).map((el) => ({ tag: el.tagName.toLowerCase(), type: el.type, name: el.name, placeholder: el.placeholder, box: box(el) })),
      transforms: [root, ...root.querySelectorAll("*")].filter((el) => mine(el) && (el === root || !el.parentElement.closest("svg")) && visible(el)).flatMap((el) => {
        const t = transformOf(el);
        return t ? [{ tag: el.tagName.toLowerCase(), path: pathFrom(el, root), box: box(el), ...t }] : [];
      }),
      boxes: all.flatMap((el) => {
        const s = getComputedStyle(el);
        const [p, l, ps] = [paint(s), el.children.length > 1 ? layout(s) : null, pseudo(el)];
        if (!Object.keys(p).length && !l && !ps.length && !some(sides(s, "padding"))) return [];
        return [{ tag: el.tagName.toLowerCase(), path: pathFrom(el, root), box: box(el), ...p, ...frame(s), ...l, ...(ps.length && { pseudo: ps }) }];
      }),
    };
  };

  /** What lies behind a section: painted ancestors, and painted absolute layers next to them. */
  const backdrop = (el) => {
    const out = [];
    const add = (n, layer) => {
      const cs = getComputedStyle(n);
      const [p, ps] = [paint(cs), pseudo(n)];
      if (Object.keys(p).length || ps.length || (!layer && some(corners(cs)))) out.push({ tag: n.tagName.toLowerCase(), path: pathFrom(n, null), layer, box: box(n), ...p, ...frame(cs), ...(ps.length && { pseudo: ps }) });
    };
    for (let n = el; n.parentElement; n = n.parentElement) {
      for (const c of n.parentElement.children) {
        if (c === n || !/absolute|fixed/.test(getComputedStyle(c).position) || found.some((f) => c.contains(f.el)) || !visible(c)) continue;
        const [a, b] = [box(c), box(el)];
        if (a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height) continue;
        for (const d of [c, ...c.querySelectorAll("*")]) if (!d.closest("svg") && !floats.some((f) => f.contains(d))) add(d, true);
      }
      add(n.parentElement, false);
    }
    return out;
  };

  window.__quboActions = [];
  const found = [];
  const missing = [];
  for (const s of sections) {
    const el = [...document.querySelectorAll(s.selector)].find((e) => {
      const r = e.getBoundingClientRect();
      return r.width && r.height;
    });
    if (el) found.push({ ...s, el });
    else missing.push(s.name);
  }
  const floats = floating.flatMap((s) => [...document.querySelectorAll(s)]).filter((el) => !found.some((f) => f.el.contains(el)) && el.textContent.trim() + el.querySelectorAll("svg,img").length);
  const nested = (el, self) => found.some((f) => f.el !== self && self.contains(f.el) && f.el.contains(el));
  const outside = (el) => !found.some((f) => f.el.contains(el)) && !floats.some((f) => f.contains(el));
  const body = document.body;
  const rest = { texts: textsIn(body, outside), media: mediaIn(body, outside), actions: actionsIn(body, outside) };
  const faces = [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replace(/^["']|["']$/g, "")} ${f.weight} ${f.style}`);

  const urls = new Map();
  const ref = (url, role) => {
    if (!url || /^(data|blob|about|javascript):/.test(url)) return;
    urls.set(new URL(url, location.href).href, role);
  };
  for (const i of document.images) {
    ref(i.getAttribute("src"), "image");
    for (const c of (i.srcset ?? "").split(/,\s+/)) ref(c.trim().split(/\s+/)[0], "image");
  }
  for (const m of window.__quboMedia?.values() ?? []) {
    m.sources.forEach((s) => ref(s.src, "video"));
    ref(m.poster, "poster");
  }
  for (const el of document.querySelectorAll("*")) {
    for (const w of [undefined, "::before", "::after"]) {
      for (const [, u] of getComputedStyle(el, w).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) ref(u, "background");
    }
  }
  for (const a of document.querySelectorAll("a[href]")) if (/\.(pdf|docx?|zip)([?#]|$)/i.test(a.href)) ref(a.href, "document");

  const ordered = found.map((f) => ({ name: f.name, kind: f.kind, selector: f.selector, ...describe(f.el, (el) => !nested(el, f.el)), backdrop: backdrop(f.el) }));
  return {
    viewport: [innerWidth, innerHeight],
    height: document.documentElement.scrollHeight,
    missing,
    header: ordered.find((s) => s.name === "header") ?? null,
    sections: ordered.filter((s) => s.name !== "header"),
    floating: floats.map((el) => ({ selector: pathFrom(el, null), ...describe(el) })),
    outside: rest,
    fonts: faces.sort(),
    hoverCapable: matchMedia("(hover: hover)").matches,
    links: [...new Set([...document.querySelectorAll("a[href]")].filter((a) => a.origin === location.origin).map((a) => a.pathname))],
    assets: [...urls].map(([url, role]) => ({ url, role })),
  };
}

/** Styles of an action, its descendants and its pseudo elements. With `diff`, only what changed since the last plain call. */
export function hoverStyles({ id, diff }) {
  const el = window.__quboActions[id];
  const PROPS = ["color", "backgroundColor", "backgroundImage", "borderColor", "boxShadow", "textShadow", "opacity", "transform", "translate", "scale", "rotate", "filter", "textDecorationLine", "textDecorationColor", "textUnderlineOffset", "fill", "stroke", "width", "height"];
  const now = {};
  for (const [i, n] of [el, ...[...el.querySelectorAll("*")].slice(0, 60)].entries()) {
    for (const w of ["", "::before", "::after"]) {
      const cs = getComputedStyle(n, w || undefined);
      if (w && ["none", "normal"].includes(cs.content)) continue;
      now[`${i === 0 ? "self" : `${n.tagName.toLowerCase()}[${i}]`}${w}`] = Object.fromEntries(PROPS.map((p) => [p, cs[p]]));
    }
  }
  if (!diff) return void (el.__quboRest = now);
  const out = {};
  for (const [k, v] of Object.entries(now)) {
    const before = el.__quboRest[k] ?? {};
    const parent = k !== "self" ? out.self : null;
    const changed = Object.entries(v).filter(([p, x]) => x !== before[p] && !(p === "color" && parent?.color === x));
    if (changed.length) out[k] = Object.fromEntries(changed);
  }
  return Object.keys(out).length ? out : null;
}

/** Plain semantic HTML of an element: known tags kept without attributes, wrappers unwrapped, loose text put in paragraphs. */
export function semanticHtml(root) {
  const BLOCK = { H1: "h1", H2: "h2", H3: "h3", H4: "h3", P: "p", UL: "ul", OL: "ol", LI: "li", TABLE: "table", THEAD: "thead", TBODY: "tbody", TR: "tr", TH: "th", TD: "td" };
  const INLINE = { STRONG: "strong", B: "strong", EM: "em", I: "em" };
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inline = (n) => {
    if (n.nodeType === 3) return esc(n.data.replace(/\s+/g, " "));
    if (n.nodeType !== 1 || n.matches("svg,script,style")) return "";
    if (n.tagName === "BR") return "<br>";
    const inner = [...n.childNodes].map(inline).join("");
    if (n.tagName === "A") return `<a href="${esc(n.getAttribute("href") ?? "")}">${inner}</a>`;
    const tag = INLINE[n.tagName];
    return tag ? `<${tag}>${inner}</${tag}>` : inner;
  };
  const isBlock = (n) => n.nodeType === 1 && (BLOCK[n.tagName] || [...n.children].some(isBlock) || /^(DIV|SECTION|ARTICLE|HEADER|FOOTER)$/.test(n.tagName));
  const blocks = (n) => {
    let out = "";
    let loose = "";
    const flush = () => {
      if (loose.trim()) out += `<p>${loose.trim()}</p>\n`;
      loose = "";
    };
    for (const c of n.childNodes) {
      if (!isBlock(c)) {
        loose += inline(c);
        continue;
      }
      flush();
      const tag = BLOCK[c.tagName];
      if (!tag) out += blocks(c);
      else if (/^(ul|ol|table|thead|tbody|tr)$/.test(tag)) out += `<${tag}>\n${blocks(c)}</${tag}>\n`;
      else out += `<${tag}>${[...c.children].some(isBlock) ? blocks(c).trim() : inline({ nodeType: 1, matches: () => false, tagName: "", childNodes: c.childNodes }).trim()}</${tag}>\n`;
    }
    flush();
    return out;
  };
  return blocks(root).trim();
}
