import { existsSync, globSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { HEIGHTS, OUT, ROOT, devDomain } from "./config.mjs";

const CACHE = join(process.env.HOME ?? "", ".cache/ms-playwright");

function loadChromium(video) {
  for (const from of [ROOT, join(ROOT, ".scratch")]) {
    try {
      const require = createRequire(join(from, "package.json"));
      const { browsers } = require(join(dirname(require.resolve("playwright-core/package.json")), "browsers.json"));
      if (video) aliasFfmpeg(browsers);
      return require("playwright-core").chromium;
    } catch (e) {
      if (e.code !== "MODULE_NOT_FOUND") throw e;
    }
  }
  throw new Error("playwright-core not found in node_modules or .scratch/node_modules");
}

/** When the installed ffmpeg is newer than this playwright-core expects, it only knows VP9: wrap it and swap the codec. */
function aliasFfmpeg(browsers) {
  const installed = globSync(join(CACHE, "ffmpeg-*/ffmpeg-linux")).sort().at(-1);
  const wanted = `ffmpeg-${browsers.find((b) => b.name === "ffmpeg").revision}`;
  if (!installed || basename(dirname(installed)) === wanted) return;
  const dir = join(OUT, "browsers", wanted);
  mkdirSync(dir, { recursive: true });
  const script = `#!/bin/sh\nfor a do shift; [ "$a" = vp8 ] && a=libvpx-vp9; set -- "$@" "$a"; done\nexec "${installed}" "$@"\n`;
  writeFileSync(join(dir, "ffmpeg-linux"), script, { mode: 0o755 });
  process.env.PLAYWRIGHT_BROWSERS_PATH = dirname(dir);
}

export async function launch({ video = false, args = [] } = {}) {
  const env = { ...process.env };
  const libs = join(ROOT, ".scratch/libs/usr/lib/x86_64-linux-gnu");
  const fonts = join(ROOT, ".scratch/fonts/fonts.conf");
  if (!env.LD_LIBRARY_PATH && existsSync(libs)) env.LD_LIBRARY_PATH = libs;
  if (!env.FONTCONFIG_FILE && existsSync(fonts)) env.FONTCONFIG_FILE = fonts;
  mkdirSync(join(OUT, "tmp"), { recursive: true });
  process.env.TMPDIR = env.TMPDIR = join(OUT, "tmp");
  const chromium = loadChromium(video);
  const executablePath = globSync(join(CACHE, "chromium_headless_shell-*/*/chrome-headless-shell")).sort().at(-1);
  if (!executablePath) throw new Error(`no chrome-headless-shell under ${CACHE}`);
  const dev = devDomain();
  return chromium.launch({
    executablePath,
    env,
    args: ["--font-render-hinting=none", "--force-color-profile=srgb", `--host-resolver-rules=MAP *.${dev} 127.0.0.1, MAP ${dev} 127.0.0.1`, ...args],
  });
}

export function contextOptions(width) {
  const phone = width < 768;
  return { viewport: { width, height: HEIGHTS[width] ?? 900 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, colorScheme: "light" };
}

/** Cookies and storage that keep intros, banners and promos away. `$now` becomes the current time. */
export async function prime(context, base, { cookies = {}, local = {}, session = {} } = {}) {
  const now = (v) => (v === "$now" ? String(Date.now()) : typeof v === "string" ? v : encodeURIComponent(JSON.stringify(v)));
  const list = Object.entries(cookies).map(([name, v]) => ({ name, value: now(v), url: base }));
  if (list.length) await context.addCookies(list);
  const map = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, now(v)]));
  await context.addInitScript(
    ({ local, session, origin }) => {
      if (location.origin !== origin) return;
      try {
        for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
        for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
      } catch {
        // Storage is blocked: the page shows its first-visit state.
      }
    },
    { local: map(local), session: map(session), origin: new URL(base).origin },
  );
}
