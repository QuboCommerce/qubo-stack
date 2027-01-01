# Parity harness

Proves two things in Chromium: a rebuilt site looks the same as its live reference, and an
existing site did not change. Output goes to `.scratch/parity/<target>/` (gitignored).

## Commands

```sh
node scripts/parity/run.mjs capture lume            # reference shots and line maps into ref/
node scripts/parity/run.mjs capture lume --verify   # shoots twice and reports the noise between runs
node scripts/parity/run.mjs compare lume --candidate https://<host>
node scripts/parity/run.mjs regress --update        # baseline, on a clean tree before a ticket
node scripts/parity/run.mjs regress                 # after the ticket; add a target name to run one
node scripts/parity/run.mjs reel lume               # motion clips into report/reel/, not gated
```

Narrow any run with `--page /x` and `--width 375`. `--inject-css '<css>'` changes the candidate
side only, to prove that a difference is caught. It never touches a baseline.

Exit codes: 0 pass, 1 difference or failed capture, 2 usage or configuration error.
The report is `report/index.html` (`report-verify/` for `--verify`).

`regress` needs the dev services up (`qd status`). A baseline holds the content of the local
database and the installed Chromium, so it is only valid on the machine that wrote it.

## What fails a page

- **Geometry**: a region's x, width, height or corner radii, a heading's font family, size,
  weight or style, or the page height. `compare` allows 2 px per box and 4 px in page height,
  `regress` allows none.
- **Line maps**: a heading, or an element marked `data-parity-lines`, breaks on different words.
- **Pixels**: a region differs by more than its budget. Each region is cropped at its own
  position, so a height change above it does not count against it.
- **Capture**: a web font did not load, a region selector matched nothing on the reference, or
  the page did not answer with a success status.

## Target JSON

| Key | Meaning |
| --- | --- |
| `kind` | `migration` (capture, compare) or `self` (regress) |
| `ref`, `candidate`, `self` | A URL, or `{"site": "<slug>"}` for a host on the dev domain. Env `QUBO_PARITY_<TARGET>_<SIDE>` overrides it, `--candidate` overrides both |
| `pages[]` | `path`, optional `query`, `candidatePath`, `candidateQuery`, `settle`, `regions` |
| `pages[].regions[]` | `{name, kind, ref, candidate}`. `kind` is `text`, `layout` or `image`. A missing selector means `#<name>`, which is a section's `anchorId` on the Qubo side |
| `autoRegions` | Selector that makes every top level match a region, for self targets |
| `probe` | Path of a short page used to pick a steady browser context, for self targets. Default the first page |
| `widths` | Default 375, 430, 768, 1024, 1440, 1920. Phone widths use device scale factor 2 |
| `masks` | Painted solid grey, box kept: random or third party content |
| `hide` | Removed with `display: none`: floating launchers and toasts |
| `prime` | Cookies, localStorage and sessionStorage per side. `$now` becomes the current timestamp |
| `settle` | Steps before the shot: `{"wait": ms}`, `{"waitFor": css}`, `{"click": css}`, `{"eval": js}` |
| `budgets` | Overrides for `compare` and `regress`, see `lib/config.mjs` for the defaults |
| `accept[]` | `{page, width?, section, type?, row?, why}`. `section` is a region name or index, `type` limits it to `geometry`, `pixels` or `lines`. Reported as accepted by `compare` only |
| `allowFonts` | Font families that may render without a web font |
| `fontAliases` | `{"reference name": "candidate name"}` in lower case without spaces, for one font file with two names |
| `reel` | Per side selectors: `menuOpen`, optional `menuClose`, `link` |

`masks` and `hide` entries are a selector for both sides, or `{ref, candidate}`. Mask the same
box on both sides. Every accepted difference also gets a row in `.plans/lume-deviations.md`. Give the row an id and repeat it in `row`.

## Inventory

Reads the numbers and the content off the live site of a target, so a rebuild copies values
instead of guessing them.

```sh
export QUBO_INVENTORY_SOURCE=<repository of the live site>
node scripts/parity/inventory.mjs lume               # every page at every width, content, assets
node scripts/parity/inventory.mjs lume --page /faq   # one page, then assets.json again
node scripts/parity/inventory.mjs lume --skip-pages  # content and assets.json only
```

Output is customer data and stays in `.private/<target>/` (gitignored):

- `inventory/<page>.json`: `views.<view>.<width>` holds the header, the sections in order and the
  floating widgets. Each section has its box, style, painted layers behind it (`backdrop`), texts
  with line breaks, media, buttons and links with hover styles, fields and transforms.
  `states.<name>.<width>` holds what opens on demand (intro, menu, chat, consent).
- `content/`: posts, questions, reviews, legal documents, assistant texts, wave art and
  `assets.json`, which maps each live file to a file in the source repository or in `content/`.

Hover styles are forced through the browser at widths with a mouse. `pointerHover` at 1440 comes
from a real pointer and also sees hover effects written in script. `random: true` marks content
the harness masks. Exit code 1 means a page failed or an asset has no file.

`lib/inventory-<target>.mjs` holds what is specific to one site: consent views, states and content
extraction. The page list, regions and masks come from the target JSON.

## Determinism

Reduced motion, animations and transitions off. Page timers of 3 seconds or more never fire, so a
gallery stays on its first slide, and the rest stop before the shot. `Math.random` is seeded,
videos stay on their poster, lazy images are loaded and decoded. A line that says `STILL MOVING`
means the page never came to rest: find the element and mask or hide it.

About one browser context in twelve draws some web font glyphs a fraction of a pixel off, on every
page it opens. `regress` therefore opens contexts until two agree on the `probe` page.

## Budgets and their limits

Pixel budgets are percent of differing pixels at a pixelmatch threshold. The `image` budget was
measured on three Lumé photos encoded like Qubo's media variants (WebP quality 80): the worst
difference at display size (against the original or a Next q75 encode) is 0.202 percent at threshold 0.2 and 0.621 percent
at 0.1. The budget is 0.7 percent at 0.1, because at 0.2 a photo 15 percent brighter still passes.

Pixelmatch ignores small colour shifts. A flat fill has to move by about 27 of 255 per channel at
threshold 0.1, and 14 at 0.05, before it counts. Check brand colours by value, not with this tool.
