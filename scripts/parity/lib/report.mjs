import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const state = (r) => (!r.pass ? "fail" : r.issues.length ? "accepted" : "pass");

const CSS = `body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#222}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:6px 10px;text-align:left;vertical-align:top}
.pass{background:#e7f6ea}.fail{background:#fbe3e3}.accepted{background:#fff3d6}article{border-top:2px solid #222;margin-top:40px;padding-top:12px}
.trio{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:start}.trio img{width:100%;border:1px solid #ccc}figure{margin:0}pre{margin:0;white-space:pre-wrap}summary{cursor:pointer;margin:8px 0;padding:2px 6px}`;

function detail(r, out, refDir, candDir) {
  const full = (dir) => esc(relative(out, join(dir, r.slug, `${r.width}.png`)));
  const regions = r.regions.map((g) => {
    const issues = r.issues.filter((i) => i.region === g.name);
    const cls = issues.some((i) => !i.accepted) ? "fail" : issues.length ? "accepted" : "pass";
    const images = g.images?.map((src, i) => `<figure><figcaption>${["ref", "candidate", "diff"][i]}</figcaption><a href="${esc(src)}"><img loading="lazy" src="${esc(src)}"></a></figure>`).join("") ?? "";
    return `<details${cls === "fail" ? " open" : ""}><summary class="${cls}">${g.index}. ${esc(g.name)} (${g.kind}) ${g.percent.toFixed(3)}%</summary><div class="trio">${images || "identical"}</div></details>`;
  });
  const lines = r.lines.map((l) => `<tr><td>${esc(l.region)}</td><td><pre>${esc(l.ref.join("\n"))}</pre></td><td><pre>${l.cand ? esc(l.cand.join("\n")) : "missing"}</pre></td></tr>`).join("");
  return `<article id="${r.slug}-${r.width}"><h2>${esc(r.path)} at ${r.width}</h2><p><a href="${full(refDir)}">full ref</a> | <a href="${full(candDir)}">full candidate</a> | <a href="#top">top</a></p>
<ul>${r.issues.map((i) => `<li class="${i.accepted ? "accepted" : "fail"}"><b>${esc(i.region)}</b> ${i.type}: ${esc(i.message)}${i.accepted ? ` (accepted${i.accepted.why ? `: ${esc(i.accepted.why)}` : ""})` : ""}</li>`).join("")}</ul>
${lines ? `<table><tr><th>Region</th><th>Ref lines</th><th>Candidate lines</th></tr>${lines}</table>` : ""}${regions.join("")}</article>`;
}

export function writeReport({ out, title, results, refDir, candDir }) {
  mkdirSync(out, { recursive: true });
  const widths = [...new Set(results.map((r) => r.width))];
  const pages = [...new Set(results.map((r) => r.path))];
  const cell = (p, w) => {
    const r = results.find((x) => x.path === p && x.width === w);
    return r ? `<td class="${state(r)}"><a href="#${r.slug}-${w}">${state(r)}</a><br>${r.worst.toFixed(3)}%, ${r.issues.length} issues</td>` : "<td></td>";
  };
  writeFileSync(
    join(out, "index.html"),
    `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style><h1 id="top">${esc(title)}</h1><p>${new Date().toISOString()}. Each cell shows the worst region.</p>
<table><tr><th>Page</th>${widths.map((w) => `<th>${w}</th>`).join("")}</tr>${pages.map((p) => `<tr><th>${esc(p)}</th>${widths.map((w) => cell(p, w)).join("")}</tr>`).join("")}</table>
${results.map((r) => detail(r, out, refDir, candDir)).join("\n")}`,
  );
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 1));
  return join(out, "index.html");
}
