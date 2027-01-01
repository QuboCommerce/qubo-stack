# Lumé Laser site script

Builds the whole Lumé site from code: organisation, site, media, fonts, theme, header, footer,
overlay, pages, settings and assistant knowledge. Customer files and sentences are not in this
repo; the script reads them from `.private/lume`.

## Run

From the repo root, with the variables of `.env` loaded (`DATABASE_URL`, storage and the storefront
revalidation settings):

```sh
bun run scripts/sites/lume/index.ts owner@example.com
```

The owner must already have an account. Add `--publish` to put a new site online: an unpublished
site answers 404.

`--only home,faq` uploads missing media and writes just those documents. Use it while working on a
page: the theme, shell and settings stay as they are.

| Variable | Default | What it is |
| --- | --- | --- |
| `LUME_OWNER_EMAIL` | first argument | account that owns the site |
| `LUME_SITE_SLUG` | `lume-laser` | site to build |
| `LUME_CONTENT` | `.private/lume/content` | texts, labels, page metadata, knowledge |
| `LUME_FONTS` | `.private/lume/fonts` | font files |
| `LUME_VIDEO` | `.private/lume/video` | WebM versions of the intro and its poster |

The other media come from the live site's files, listed in `.private/lume/content/assets.json`.

## Safe to run again

A second run without changes uploads nothing and adds no revisions. The script compares files by
content and publishes a document or the theme only when it changed.

A rerun does overwrite Studio edits to the theme, header, footer, overlay, settings and every page
that has a builder. Pages without a builder get a placeholder once and are then left alone. The home
page is rewritten on every run.

## Files

| File | What it does |
| --- | --- |
| `index.ts` | order of the steps |
| `content.ts` | reads the private texts, shapes page links |
| `media.ts` | uploads media and fonts, `kit.get(path)` returns a file as a media value |
| `theme.ts` | puts fonts, logos, artwork and intro videos into the `lume` theme of `@qubo/stylekit` |
| `copy.ts` | texts and images of a live page by section, line breaks by word count |
| `document.ts` | gives blocks fixed ids and checks the document |
| `shell.ts` | header, footer, overlay |
| `settings.ts` | business details, SEO, consent, app, integrations, redirects, knowledge |
| `pages/index.ts` | page list, builders, placeholders |

## Add a page

1. Write `pages/<slug>.ts` that exports a builder: it takes the media kit and returns
   `toDocument("lume-<slug>", [...])`, with the sections made by `section()` and `block()` from
   `../lib/build`.
2. Add it to `builders` in `pages/index.ts`, with the page slug as key (`home` for the home page).
3. Give each section the `anchorId` that `scripts/parity/targets/lume.json` uses as region name.
4. Run the script, then
   `node scripts/parity/run.mjs compare lume --page /<slug> --width 1440`.

The header has light text for the brown page. A page whose first section is a light card at the very
top hides it: leave the brown page visible behind the header.
