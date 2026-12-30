import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./config.mjs";
import { semanticHtml } from "./inventory-page.mjs";

const consent = (all) => ({ lume_cookie_consent: { v: 1, status: "saved", updatedAt: 1, categories: { necessary: true, functional: all, analytics: all, marketing: all } } });

/** Second capture of the pages where consent changes what is shown. */
export const views = { all: { paths: ["/booking", "/pricing", "/contact", "/pwa"], cookies: consent(true) } };

/** Interface that only exists after an action or on a first visit. `prime` replaces keys of the target's own. */
export const states = [
  { name: "intro", path: "/", query: "", widths: [375, 1440], noScroll: true, sections: [{ name: "intro", selector: ".fixed.inset-0.z-100" }] },
  { name: "menu", path: "/", widths: [375, 430], steps: [{ click: "[data-slot=sheet-trigger]" }], sections: [{ name: "menu", selector: "[data-slot=sheet-content]" }] },
  { name: "chat", path: "/", widths: [375, 1440], steps: [{ click: "[aria-label='Open chat']" }], sections: [{ name: "chat", selector: "div:has(> div [aria-label='Sluit chat']), div:has(> div > [aria-label='Sluit chat'])" }] },
  { name: "consent", path: "/", widths: [375, 1440], prime: { cookies: {} }, steps: [{ waitFor: "[aria-label='Cookie voorkeuren']" }], sections: [{ name: "consent", selector: "[aria-label='Cookie voorkeuren']" }] },
  { name: "giftcard", path: "/booking", widths: [375, 1440], prime: { local: {} }, steps: [{ waitFor: "[data-sonner-toast]" }], sections: [{ name: "giftcard", selector: "[data-sonner-toast]" }] },
  { name: "answer", path: "/faq", widths: [375, 1440], steps: [{ click: "main.z-10 > main > section button.w-full" }], sections: [{ name: "questions", selector: "main.z-10 > main > section" }] },
];

const LEGAL = ["algemene-voorwaarden", "wettelijke-info", "privacybeleid", "cookiebeleid", "gebruiksvoorwaarden", "reviewbeleid"];

/** The subset the posts use: `##` headings, lists, paragraphs, and inline links, bold and italics. */
export function markdownToHtml(source) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inline = (s) =>
    esc(s)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|\W)\*(\S.*?)\*(?=\W|$)/g, "$1<em>$2</em>");
  const out = [];
  let list = null;
  let text = [];
  const flush = () => {
    if (text.length) out.push(`<p>${inline(text.join(" "))}</p>`);
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`);
    text = [];
    list = null;
  };
  for (const line of source.split("\n").map((l) => l.trim())) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^([-*]|\d+\.)\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = Math.max(2, heading[1].length);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    } else if (item) {
      const tag = /\d/.test(item[1]) ? "ol" : "ul";
      if (list?.tag !== tag) flush();
      list ??= { tag, items: [] };
      list.items.push(item[2]);
    } else if (!line) flush();
    else {
      if (list) flush();
      text.push(line);
    }
  }
  flush();
  return out.join("\n");
}

/** The wave art as files: one per intensity, position and screen variant, plus the home cards' own copy. */
function waves(source, out) {
  mkdirSync(join(out, "art"), { recursive: true });
  const component = readFileSync(join(source, "components/ui/wave-background.tsx"), "utf8");
  const svgsOf = (code) => [...code.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((m) => m[0]).filter((s) => s.includes('viewBox="0 0 900 600"'));
  const variants = ["mobile", "desktop"];
  const write = (file, paths, about) => {
    const body = paths.map((p) => `  <path fill="${p.fill}" d="${p.d}"/>`).join("\n");
    writeFileSync(join(out, "art", file), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" preserveAspectRatio="none">\n${body}\n</svg>\n`);
    return { file: `art/${file}`, ...about };
  };
  const list = [];
  const shapes = svgsOf(component).map((svg) => [...svg.matchAll(/<path\s+d="([^"]+)"\s+fill=\{colors\.(wave\d)\}/g)].map(([, d, wave]) => ({ d, wave })));
  if (shapes.length !== 2 || shapes.some((s) => s.length !== 4)) throw new Error("wave-background.tsx no longer holds two drawings of four waves");
  for (const intensity of ["subtle", "medium", "full"]) {
    const colors = Object.fromEntries([...new RegExp(`${intensity}: \\{([^}]*)\\}`).exec(component)[1].matchAll(/(wave\d): "(#\w+)"/g)].map(([, k, v]) => [k, v]));
    const opacity = Number(new RegExp(`${intensity}: "opacity-(\\d+)"`).exec(component)[1]) / 100;
    for (const position of ["top", "bottom", "both"]) {
      variants.forEach((screen, i) => {
        const paths = shapes[i].filter(({ wave }) => (wave === "wave1" ? position !== "bottom" : wave === "wave4" ? intensity === "full" && position !== "top" : true)).map(({ d, wave }) => ({ d, fill: colors[wave] }));
        list.push(write(`wave-${intensity}-${position}-${screen}.svg`, paths, { intensity, position, screen, opacity, from: "components/ui/wave-background.tsx" }));
      });
    }
  }
  const home = svgsOf(readFileSync(join(source, "components/home-content-v2.tsx"), "utf8"));
  const homePaths = home.map((svg) => [...svg.matchAll(/<path d="([^"]+)" fill="(#\w+)"/g)].map(([, d, fill]) => ({ d, fill })));
  if (homePaths.length < 2 || homePaths.some((p) => !p.length)) throw new Error("no wave art found in home-content-v2.tsx");
  const seen = new Set();
  homePaths.forEach((paths, i) => {
    const key = JSON.stringify(paths);
    if (seen.has(key)) return;
    seen.add(key);
    const screen = /lg:hidden/.test(home[i]) ? "mobile" : "desktop";
    const n = list.filter((w) => w.from.includes("home") && w.screen === screen).length;
    list.push(write(`wave-home${n ? `-${n + 1}` : ""}-${screen}.svg`, paths, { screen, opacity: Number(/opacity-(\d+)/.exec(home[i])[1]) / 100, from: "components/home-content-v2.tsx" }));
  });
  return list;
}

/** Everything the site build needs that is not a measurement. Returns the generated art for `assets.json`. */
export async function content({ base, source, out, open, log }) {
  const json = (file, data) => {
    mkdirSync(join(out, file, ".."), { recursive: true });
    writeFileSync(join(out, file), typeof data === "string" ? `${data.trim()}\n` : `${JSON.stringify(data, null, 2)}\n`);
  };
  registerHooks({
    resolve: (spec, ctx, next) => (/^\.\.?\//.test(spec) && ctx.parentURL?.startsWith(pathToFileURL(source).href) && !/\.\w+$/.test(spec) ? next(`${spec}.ts`, ctx) : next(spec, ctx)),
  });
  const load = (file) => import(pathToFileURL(file).href);
  const [blog, faq, reviews, kb, prompt, { sanitizePostBody }] = await Promise.all([
    ...["lib/blogposts.ts", "lib/content/faq.ts", "lib/reviews-data.ts", "lib/chatbot/knowledge-base.ts", "lib/chatbot/system-prompt.ts"].map((f) => load(join(source, f))),
    load(join(ROOT, "packages/studio/src/post-body.ts")),
  ]);

  for (const { content: body, ...front } of blog.blogPosts) json(`blog/${front.slug}.json`, { ...front, html: sanitizePostBody(markdownToHtml(body)) });
  json("faq.json", { categories: Object.entries(faq.faqCategories).map(([id, label]) => ({ id, label, items: faq.faqData.filter((f) => f.category === id).map(({ question, answer }) => ({ question, answer })) })) });

  const answer = await fetch(`${base}/api/reviews`);
  const live = answer.ok ? (await answer.json()).reviews : [];
  json("reviews.json", {
    fetchedAt: new Date().toISOString(),
    placeId: reviews.LUME_PLACE_ID === "ChIJExample" ? null : reviews.LUME_PLACE_ID,
    manual: reviews.salonizedReviews,
    google: live.filter((r) => r.source === "google"),
  });

  const knowledge = kb.buildKnowledgeBase();
  if (!prompt.SYSTEM_PROMPT.includes(knowledge)) throw new Error("the system prompt no longer embeds the knowledge base");
  json("assistant/prompt.md", prompt.SYSTEM_PROMPT.replace(knowledge, () => "{{knowledge}}"));
  json("assistant/knowledge.md", knowledge);
  json("assistant/messages.json", { welcome: prompt.WELCOME_MESSAGE, fallback: prompt.FALLBACK_MESSAGE, suggestions: kb.CHAT_SUGGESTIONS, suggestionsAlt: kb.CHAT_SUGGESTIONS_ALT });

  const page = await open("/consult-guidelines");
  const index = [];
  const buttons = page.locator("main nav:has(button) button");
  if ((await buttons.count()) !== LEGAL.length) throw new Error(`expected ${LEGAL.length} legal tabs, found ${await buttons.count()}`);
  for (const [i, id] of LEGAL.entries()) {
    await buttons.nth(i).click();
    await page.waitForFunction((want) => location.hash === `#${want}` && document.querySelectorAll("main nav:has(button) + div h1").length === 1, id);
    await page.waitForTimeout(900);
    const root = page.locator("main nav:has(button) + div > div > div");
    const head = await root.locator("> div").first().evaluate((el) => ({ title: el.querySelector("h1").textContent.trim(), notes: [...el.querySelectorAll("p")].map((p) => p.textContent.trim()) }));
    const [short, label] = await buttons.nth(i).locator("span span").allTextContents();
    const html = await root.locator("> div").last().evaluate(semanticHtml);
    json(`legal/${id}.html`, html);
    index.push({ id, label, shortLabel: short, title: head.title, subtitle: head.notes.find((n) => !n.startsWith("Laatste update")) ?? null, lastUpdated: head.notes.find((n) => n.startsWith("Laatste update"))?.replace(/^Laatste update:\s*/, "") ?? null, file: `${id}.html` });
  }
  await page.close();
  json("legal/index.json", index);
  log(`  content: ${blog.blogPosts.length} posts, ${faq.faqData.length} answers, ${reviews.salonizedReviews.length} manual and ${live.filter((r) => r.source === "google").length} Google reviews, ${index.length} legal documents`);
  return waves(source, out);
}

/** The two logos, whichever pages happen to show them. */
export const extraFiles = ["public/branding/lume-cream.svg", "public/branding/lume-darkbrown.svg"];

/** Every face `lib/fonts.ts` declares, with its weight and style. */
export const fontFiles = (source) =>
  [...readFileSync(join(source, "lib/fonts.ts"), "utf8").matchAll(/path: '\.\.\/([^']+)', weight: '(\d+)', style: '(\w+)'/g)].map(([, file, weight, style]) => ({ file, weight, style }));
