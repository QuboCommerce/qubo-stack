# qubo-storefront

One Next.js app serves every site of the instance, chosen by the request host.

## Host resolution (`lib/site.ts`)

`proxy.ts` rewrites every request to `/sites/<host>/<path>` and sets `x-qubo-host` / `x-qubo-path`.
The site is then resolved in this order:

1. `QUBO_DEV_SITE_HOSTS` (`host=slug,…`, local dev)
2. `<slug>.<PLATFORM_BASE_DOMAIN>` (dev: `hm-froid.dev.by-ali.dev`)
3. `site_domain.hostname` via the API
4. `STOREFRONT_DEFAULT_SITE` (single-site installs)

`qubo.*` hosts 404 (admin), `/admin` redirects to the admin host.

## SEO

| Route | Source |
| --- | --- |
| `/sitemap.xml` | `GET /v1/render/sitemap`: home, published pages (with titles), and with `catalog` the collections and products, with `blog` the `/blog` page and the published posts (each in its own language only) |
| `/robots.txt` | Blocks everything on dev/preview hosts, otherwise points at the sitemap |
| `<link rel=canonical>` | Primary verified domain + path, query dropped |
| `<title>` | `<page> \| <site title>`; the site title is Settings > Business & SEO (else the site name). The home page carries its Studio title or the site title alone |
| `<meta name=description>` | Page or product description, else the site description from Business & SEO, else General |
| Icons, `referrer` | `siteHead` in `lib/seo.tsx`. Icons come from the theme Brand; an SVG mark is also the Safari `mask-icon`, in the primary colour. Phone numbers and addresses keep the browser's default auto-linking |
| `og:image` | The page, product or collection image, else the theme Brand `ogImage` |
| JSON-LD | `lib/seo.tsx` builds it, `JsonLd` of `@qubo/blocks` writes it. Every page: `Organization`, `WebSite` and, once an address is set, the business (`LocalBusiness` or the chosen subtype) with phone, hours, geo, price range and social profiles (`sameAs`). Products: `Product` with `Offer` / `AggregateOffer`. Blog posts: `Article` with dates, author, images and publisher. Products, collections, posts and pages: `BreadcrumbList` |

- Non-primary verified domains (and `www.<primary>`) 308 to the primary domain, path kept.
- A missing page checks the `redirect` table (legacy URLs) before rendering the `not_found` template.
- Dev (`QUBO_DEV=1`) is always `noindex` and canonical to its own host.
- The `SiteTree` block (`/plan-du-site` blueprint) is filled by `loadBlockData` from the same sitemap plus the category tree, so a human-readable site map never drifts from the XML one.
- `CollectionHeader` is filled the same way: breadcrumb (parent chain from home), description, product count of the whole subtree, and the child shelves. `/collections/all` uses its `allTitle`.
- `SteelReveal` is a CSS-only scroll-driven hero (two steel doors open on `animation-timeline: view()`); it degrades to its open state without scroll timelines or under reduced motion. Sticky headers publish `--qb-header-h` so pinned sections start below them.
- `/v1/catalog/products?category=` returns the subtree, since imported products hang on leaf categories.
- Imported names are shown through `tidyName` (`lib/names.ts`): all-caps categories and lowercase product names become sentence case in titles, cards, breadcrumbs and JSON-LD. Mixed case is left alone.
- Structured data only repeats what the merchant typed in Settings > Business & SEO and the
  organisation record (legal name, numbers, address): a missing field is left out, never guessed.
- Blocks read the same facts from `ctx.metadata.site.business` on the storefront. The editor canvas does not set it.
- `<meta name=keywords>` is not emitted: search engines ignore it.

## Reviews

The `Reviews` section (`packages/blocks/src/library/sections/reviews.tsx`) shows a list kept by hand, the reviews of the site's place on Google, or both.

- Google needs the `google_places` integration (Settings > Integrations). `lib/reviews.ts` asks `GET /v1/reviews/google` (`getGoogleReviews`), and only the API calls Google, so a visitor's browser never does.
- The API asks Google once an hour per place and language. When Google fails it answers with the last good result and tries again after five minutes. Without one, the section shows the list kept by hand.
- Review content from Google stays in the memory of the API process. Google's terms do not allow storing it, so it is not in the database and the storefront fetches it with `no-store`. A restart starts empty.
- `mergeReviews` (`library/review-list.ts`) puts the kept list first and drops a kept Google review when the same author is in the live answer. It then applies the lowest rating, the shuffle and the maximum.
- `AggregateRating` is only in the page when the section's `structuredData` is on (off by default) and Google returned a rating. Turn it on for first-party reviews only.
- The carousel is a row that scrolls by itself; `runtime/reviews.ts` adds the buttons and autoplay. The editor shows no Google reviews and nothing moves there.

## Online booking

The `Booking` section (`library/sections/booking.tsx`) needs the site's `booking` capability. It shows a widget, a list of services or a button from Salonized, Calendly or another address.

- `library/booking.ts` is the registry: per provider it checks the account and builds the addresses. An "Other address" is framed only when `embedOf` allows its host. Any other https address becomes a button.
- Salonized has two account names. The widget needs the company id from the salon's widget code (`AJt97...`). The services list and the booking page need the name before `.salonized.com`, which is what the `salonized` integration stores. With only the name, widget mode shows the services list.
- A section without an account uses the site's `salonized` integration. The API sends that name with the layout, only for sites with `booking`, and blocks read it from `ctx.metadata.booking`.
- With a cookie banner, everything waits for functional consent behind `consentGate`, with the fallback link beside the button that allows it.
- `runtime/booking.ts` requests the Salonized script once, when the widget may load. After that it calls `szLoader.init()` for a widget that comes back. The editor never starts it and shows a box of the chosen height.

## Blog pages

| Route | Renders |
| --- | --- |
| `/blog` | The `blog` template. Its first `PostList` without a category or tag is the main list: it shows all posts, newest first, `limit` per page |
| `/blog?category=<slug>` | The main list with only that category, `noindex, follow`, also on `/blog/page/<n>?category=<slug>`. Only when the list shows category buttons (`filter: categories`); an unknown category counts as none |
| `/blog/page/<n>` | The same template on page n, `noindex, follow`. `/blog/page/1` goes to `/blog`, a page past the end is a 404 |
| `/blog/<slug>` | The `article` template, filled with the post. `?preview=<token>` shows a draft, never cached and `noindex` |

- Code: `app/sites/[site]/blog/`, `lib/blog-page.tsx`, `lib/posts.ts`. Without the `blog` capability all three are 404.
- Blocks (`packages/blocks/src/library/sections/blog.tsx`): `PostList`, `RelatedPosts`, `ArticleHeader`, `ArticleBody`, `ArticleGallery`. `loadBlockData` fills the lists; the post itself is `ctx.metadata.data.article`. In the editor the post blocks show a sample post.
- `ensureBlogTemplates` (`packages/studio/src/provision.ts`) creates the two templates when the Blog feature is switched on, when the Studio lists its views and when the storefront first asks for one. An existing template is never replaced.
- Category buttons are plain links to `/blog?category=`, so they work without a script. On other pages they lead to the blog page too. They are left out for a list with its own category or tag.
- On a not-found page Next may draw everything in the browser, where React does not run `<script>` tags. Inline scripts therefore go through `InlineScript` (`packages/blocks/src/inline-script.tsx`).
- A post lives in one language, so posts have no `hreflang`, and the language switch leads to `/blog` in the other language.
- The slug `blog` is reserved: a page cannot take it.

## Blog API

All need the `blog` capability (404 `not_found` without it). Services: `packages/studio/src/posts.ts`.

| Route | Client | Notes |
| --- | --- | --- |
| `GET /v1/blog/posts` | `listPosts` | `page`, `limit` (12, max 50), `category` (slug), `tag`, `locale`, `related` (slug of a post: left out, shared categories first, then newest) |
| `GET /v1/blog/categories` | `listPostCategories` | `locale`; only categories with a published post in that language, by name |
| `GET /v1/blog/posts/:slug` | `getPost` | `locale`, `preview` (post preview token) |

- A post is one row in one language; slugs are unique per site and language, and there is no fallback to another language. Without `locale` the primary one is used.
- Drafts show in both routes when the site preview is unlocked (`x-qubo-preview`), and in the detail route with a token from `createPreviewToken({ siteId, documentId: post.id })`.
- `bodyHtml` is sanitised on save. It may hold `page:<slug>` and `product:<slug>` links, which the page that renders it must turn into paths. Covers and galleries come back as media URLs with width, height and alt.
- There is no draft copy of a live post: saving a published post updates the page and revalidates the site.
- Posts are written in the admin under `/[site]/blog`, shown when the Blog feature is on (Settings, General). Its preview link redirects to `/blog/<slug>` on the site, with a fresh `?preview=` token for a draft, so the post page must pass `preview` on to `getPost`.

## Languages

Only the language part of a locale shows in URLs. The primary language lives at the root; every
other published `site_locale` is served under `/<lang>` (`/nl/...`). The proxy strips the prefix
(`splitLocalePath` from `@qubo/shared/locale-url`), rewrites to `/sites/<host>/<rest>` and passes
the locale as `x-qubo-lang`; `getStorefront` turns it into `sf.locale`, `sf.basePath` and
`sf.locales`. `/fr/...` on a French-primary site 308s to the root; an unknown prefix is a 404.

| What | Where it is translated |
| --- | --- |
| Block text, richtext, media alt | `translation` rows `document:<id>`, path `<nodeId>.<field>`; the document root title is `root.title` |
| Page title, meta title, meta description, slug | `translation` rows `page:<id>`, written by `upsertPageTranslations` (slugs must be unique per locale) |
| Site meta title and description | `translation` rows `site:<id>`, `upsertSiteTranslations` |
| Catalogue names and descriptions | not yet; `/collections` and `/products` paths are shared across languages |

- Secondary-language pages are reached by their translated slug (`/nl/levering-en-betaling`);
  the primary slug under a prefix 308s to it. A translated title wins over an untranslated meta title.
- `RenderMetadata.basePath` is `""` for the primary language and `/<lang>` otherwise (it was `/`,
  which turned local links into protocol-relative `//path` URLs). `localHref` maps `/#id` to
  `<base>#id` so home anchors work in every language.
- `RenderMetadata.basePath` and `localHref` prefix every link a block builds (`resolveLink`,
  header brand, search, account, cart). `metadata.links` maps `page:<slug>` to the localized path.
- `<html lang>`, `og:locale`, `BreadcrumbList` and `inLanguage` follow `sf.locale`; `<head>`
  carries `hreflang` for every served language plus `x-default` (the primary); the sitemap
  repeats them as `xhtml:link`; robots blocks `/<lang>/cart`, `/account`, `/search` per language.
- `SiteHeader` renders a `FR | NL` switch (`languageSwitch` field, `.qb-site-lang`) that points
  at the same page in each language.
- Two-letter page slugs at the root are shadowed by the prefix (`/nl` is a language, never a page).
- `scripts/sites/hm-froid.ts` writes the Dutch overlay from `hm-froid.nl.ts` after each publish by
  matching the French text; the Studio has no UI for page-level and site-level translations yet.

## Caching and publish

API reads go through Next's data cache, tagged `site:<slug>` (and `layouts` for host lookups), TTL 300 s.
Publishing in the admin calls `notifyRevalidate` (`@qubo/studio`), which POSTs `{ site, tags }`
to `QUBO_REVALIDATE_<SLUG>` or `QUBO_REVALIDATE_URL` (this app's `/api/revalidate`), signed with
`QUBO_REVALIDATE_SECRET` (HMAC-SHA256 in `x-qubo-signature`). The site's cache is dropped at once.
`qd` sets both variables in dev (secret in `.qubo/revalidate.secret`).

## Commerce

Sites with the `commerce` capability get a client cart (`localStorage` key `qubo-cart:<siteId>`,
max 10 lines × 20), the `ProductDetail` and `Cart` blocks, and `/checkout/success` (clears the cart).
`/api/checkout` (this app) forwards the cart to qubo-api `POST /v1/checkout` with the visitor's origin;
the API re-prices every line, only accepts origins on the platform domain, verified site domains or
`QUBO_DEV_SITE_HOSTS`, and creates a Stripe Checkout Session. `POST /webhooks/stripe` records the
paid order (idempotent per session), decrements stock and emails the customer via Resend.
Without `STRIPE_SECRET_KEY` checkout answers 503 and the cart shows its error label.

Webhook endpoint: `https://api.<base>/webhooks/stripe`, events `checkout.session.completed`
and `checkout.session.async_payment_succeeded`.

| API var | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Stripe API key and webhook signing secret |
| `CHECKOUT_COUNTRIES` | Shipping countries (default `BE,FR,LU,NL`) |
| `CHECKOUT_AUTOMATIC_TAX` | `0` disables Stripe Tax |
| `CHECKOUT_SHIPPING_CENTS` / `CHECKOUT_SHIPPING_LABEL` | Optional flat shipping rate |
| `RESEND_API_KEY` / `ORDER_EMAIL_FROM` | Order confirmation email |
| `EMAIL_FROM` | Sender for inbox replies and form notifications (falls back to `ORDER_EMAIL_FROM`) |
| `EMAIL_INBOUND_DOMAIN` / `RESEND_WEBHOOK_SECRET` | Inbound e-mail into the inbox (see Forms, chat and e-mail) |

## Customer accounts

Sites with the `accounts` capability proxy `/api/auth/*` to qubo-api's Better Auth (one identity
across the platform) and serve `/api/account` (profile + this site's orders). The proxy forwards
`x-qubo-site` and `x-forwarded-host/proto`, so session cookies are `__Secure-`, HttpOnly and
**host-only on the site's own domain**; the API trusts a request origin only if it serves that site.
The `Account` block renders sign-in / create-account, then profile and orders. Orders are linked
by `customer_id` (Stripe `client_reference_id` at checkout), never by email, because sign-up does
not verify email yet. First visit registers a `site_customer` row. Password reset needs an email
sender and is not wired yet.

## Admin host and the Edit pen

The panel lives at `qubo.<site domain>` (`ADMIN_SUBDOMAIN`, dev override `QUBO_ADMIN_HOSTS`);
build its URLs with `@qubo/shared/admin-url`, never by hand. The edge (Traefik, fed by `/v1/edge/traefik`) sends `qubo.*` to qubo-admin;
the storefront 404s on them and 302s `/admin*` to the panel. The panel opens the site of its host
(`qubo.hmfroid.be` → HM Froid), trusts `https://qubo.<verified domain>` origins dynamically, sends
`X-Robots-Tag: noindex` + a disallow-all `robots.txt`, and serves a per-site web-app manifest.

- **Admin session:** `__Secure-qubo-admin.session_token`, HttpOnly, **host-only** on the panel host
  (Better Auth only reads `__Secure-`, so no `__Host-` prefix). Never on the parent domain.
- **`qubo_staff` hint:** after sign-in the panel sets `qubo_staff=<siteId>.<siteId>` on the
  registrable parent domain (`tldts`), cleared on sign-out. It grants nothing.
- **Edit pen:** `RenderView` mounts `StaffBar` (client). When the hint names this site it calls
  `GET <panel>/api/me` with credentials (CORS: exact verified-domain origins; dev site hosts in dev)
  and only then shows Edit page (`/<slug>/studio?doc=<documentId>`) · Theme · Dashboard, dismissible
  per session. Pages stay fully cached; guests never see it.
- **Open Qubo:** `/api/account` adds `panelUrl` (panel sign-in, e-mail prefilled) for staff of the
  site; the Account block shows it as a button. One-time handoff tokens replace this in Phase 2.

## Forms, chat and e-mail

- **Forms:** every form block posts to `/api/forms/:key` (JSON, urlencoded or multipart; no-JS posts
  get a 303 back with `?form_status=sent|error`). It forwards to `POST /v1/forms/:key` with a signed
  visitor IP for rate limiting. Submissions open inbox conversations.
- **Chat** (`ChatLauncher` block, "Live chat"; requires `leads`): `/api/chat` (thread),
  `/api/chat/messages` (send) and `/api/chat/stream` (SSE of staff replies) proxy to `/v1/chat*`.
  Anonymous visitors are identified by the httpOnly `qb_chat` cookie (minted on the first message,
  path `/api/chat`, 180 days; only its sha256 is stored), signed-in customers by their session; an
  anonymous chat is claimed by the customer who signs in on that browser. Visitors only ever see
  public messages. Put the block in the footer layout to show it on every page. Visitors can attach
  up to 3 images or PDFs (10 MB each) per message unless the block's "Visitors can send files" is
  off; the send is then multipart, and `/api/chat/files/<id>` streams a file back only to the
  visitor whose chat it's in. Visitor files are deleted after 30 days unless staff keep them.
  `status` is a line under the title. `suggestions` shows questions to tap until the first message;
  a tap sends that question on its own and leaves a draft and its picked files in the form.
- **E-mail in:** Resend receives mail on `EMAIL_INBOUND_DOMAIN` and calls
  `POST https://api.<base>/webhooks/resend` (event `email.received`, signed with
  `RESEND_WEBHOOK_SECRET`). Mail to `<site-slug>@<domain>` opens an `email` conversation, so a
  shop's own mailbox can forward there. Staff replies carry `Reply-To: reply+<conversationId>@<domain>`
  and a `<messageId@sender-domain>` Message-ID, so answers thread back by address, by
  In-Reply-To/References, or as a last resort by sender plus subject (open threads, 30 days).
  Quoted history is stripped from replies. Auto-replies, DMARC failures, our own sender and
  duplicates (Message-ID) are dropped; 30 mails per sender per site per hour. Attachments are
  imported into private storage (up to 10 per mail, inbox file types only); the rest are listed by
  name in the message. Needs file storage (`STORAGE_DIR` or `STORAGE_ENDPOINT`) on the API.

## Consent and analytics

Settings > Privacy, stored in `site_settings.consent`, off by default. When off, `/v1/render/layout`
carries nothing about it, embeds load directly and Google Analytics never loads.

- The banner is in every page's HTML, closed and the same for everyone, so pages stay cacheable.
  `runtime/consent.ts` opens it for visitors without an answer, after the intro.
- The answer is the first-party cookie `qb_consent` (180 days). Its version is the list of categories,
  so changing the list asks again.
- `Embed` and `Map` hold their iframe back until its category is agreed to: YouTube, Vimeo and Spotify
  are marketing; Google Maps, Calendly, Typeform and Salonized are functional. Withdrawing takes the
  iframe out again.
- `window.qubo.consent` has `get()`, `set({ analytics: true })` and `on(listener)`. It only exists on
  sites with a banner.
- Google Analytics (Integrations, one measurement ID per web address) is requested only after consent
  to analytics, with Consent Mode v2 signals. An address without its own ID uses the first one, except
  on dev hosts, which need an exact match. It never loads on preview hosts or for signed-in staff of
  the site (the `qubo_staff` hint cookie).
- A theme's Google Fonts stylesheet is not gated. Upload fonts to avoid that request.

## Installable app

Settings > App, stored in `site_settings.app`, off by default. When off, pages have no manifest link
and `/manifest.webmanifest` and `/app-icon/*` answer 404.

- `/manifest.webmanifest` is made per site and language (`lib/app.ts`). Its `id` and `scope` are `/`,
  so all languages are one app.
- `/app-icon/<name>.png` draws the icon as a square PNG (192, 512, 512 maskable, 180 for Apple) on the
  theme's browser bar colour. The `v` in the address changes with the picture and the colour.
- `runtime/app.ts` answers the `install-app` action. With a `beforeinstallprompt` it opens the browser's
  prompt, otherwise the install sheet with the steps for this browser. Inside the app of Instagram,
  Facebook and others the sheet says which browser to open instead.
- `?install` at the end of any address opens the sheet, for a QR code or a link in a message.
- An inline script sets `data-qb-display` (`standalone` or `browser`) on `<html>` before the first paint.
- The page setting `footer: hide` leaves the site footer off one page, whatever its kind.
- A page with kind `app` has no header, footer or index listing and stays out of the sitemap.
- There is no service worker: the installed site needs a connection.

## Screens

Pages on TVs in the venue, made in the admin under Screens (`screen` table, `@qubo/studio`
`screens.ts`). The TV opens `/screen/<token>`; `/screen` opens the site's default screen.

- `components/screen-player.tsx` shows the page in a frame of exactly 1920 x 1080 or 1080 x 1920 and
  scales it to the TV. Pages of kind `screen` have no header, footer, overlay, analytics or chat.
- Every 30 seconds the player asks `/api/screen/<token>/version`. That request is also the "last seen"
  in the admin. On a new version the next frame loads behind the current one, then they swap.
- The page also reloads once an hour, because prices change without a publish.
- Without a connection the current page stays. After a restart of the TV it needs the network.
- An unknown address, or a page that is not published, shows a neutral notice.
- `?preview=1` (the preview link in the admin) does not count as "last seen".
- The plan limit is only checked in the admin. Playback never looks at it.

## Media

`/api/media/<org>/<asset>.<ext>` serves media-library files straight from storage (`@qubo/storage`
`serveMedia`), so block and product image URLs are relative and work on every host of a site. Files
are immutable (a new upload gets a new id) and cached for a year.

Original files answer byte ranges (`206`, `416`), `HEAD` and `If-None-Match`, which Safari needs to
play video and every browser needs to seek. Resized images (`?w=`) do not. Videos may be MP4, WebM
or MOV up to 200 MB; the library warns above 25 MB (`MAX_VIDEO_BYTES`, `WARN_VIDEO_BYTES` in
`@qubo/storage`). When `ffmpeg` and `ffprobe` are on the admin's PATH, an upload also stores the
video's size and duration and adds a poster frame to the library; without them it is skipped.

## Section kits

A section kit is a family of blocks that carries its own CSS, icons and behaviour, for a design
that the generic library cannot express. The first is `chapters` (HM Froid "Cobalt Chapters", a
port of a hand-made landing page). Files live in `packages/blocks/src/library/kits/<kit>/`.

- **Turned on per theme.** `theme.kits` lists `{ id, assets }`; `assets` maps names used by the
  kit CSS (`inox-grain`) to media ids. `ThemeStyles` emits the kit CSS only when the theme lists
  the kit, and the Studio's Add section dialog hides kit blocks otherwise (`def.kit`,
  `sectionCatalog(registry, capabilities, kits)`).
- **CSS is ported, not hand-written.** `node scripts/kits/port-css.mjs scripts/kits/<kit>.port.mjs
  <source.css>` prefixes every class with `qb-<short>-`, scopes it under `[data-kit="<kit>"]`,
  maps the source palette and fonts to theme tokens, appends `overrides.css` and writes
  `styles.ts`. Edit `overrides.css` or the port config, never `styles.ts`; regenerate after.
- **Markup mirrors the source DOM** so the ported CSS applies unchanged; every visible string,
  link and image is a Puck field. Text used in an attribute (`aria-label`, `data-*`) is
  `inline: false`.
- **Behaviour** (menu, carousel, partner drift, reveals, parallax) is `runtime/<kit>.ts`, started
  by `runtime/site.ts` only when the page holds a kit section. It does not run in the Studio, so
  reveals stay visible there and Puck's inline-text span is reset in `overrides.css`.
- **Theme fonts.** A theme with a kit loads every weight its Google fonts declare, because kit CSS
  picks weights outside the type roles (`googleFontsUrl`).
- **Arrows are icons.** The source's text glyphs (↗ ← → ↑) are lucide arrows (`ArrowIcon` in
  `shared.tsx`, class `qb-ch-arrow-icon`, 1em), kept inside the original spans so the source's
  colour and hover rules still apply.
- **No sideways overflow.** Every kit section clips `overflow-x`, because reveal offsets
  (`translate3d(23px,...)`) widened the page on phones, in the source too.
- **Hero texture** (`ChapterHero.texture`: faint, visible, strong) sets `data-ch-texture`, which
  tunes the grain opacity and the paper wash in `overrides.css`. "faint" is the source; the wash
  keeps its angle so the headline stays readable.
- Known costs: the kit CSS is about 109 KB inline per page that uses it; the source's WebGL metal
  shader is not ported (`[data-ch-steel]` is parallax only).

## Maintenance

When `site_settings.maintenance_mode` is on (and `maintenance_end` not passed), every page renders the
site's `maintenance` template, or a built-in notice with `maintenance_message`, with status 200.

## Env

| Var | Purpose |
| --- | --- |
| `QUBO_API_URL` | qubo-api base URL (server-side) |
| `PLATFORM_BASE_DOMAIN` | Platform subdomains, e.g. `dev.by-ali.dev` |
| `STOREFRONT_DEFAULT_SITE` | Fallback site slug for single-site installs |
| `QUBO_ADMIN_HOSTS` | Dev admin host override (default `qubo.<host>`) |
| `ADMIN_SUBDOMAIN` | Admin host prefix (default `qubo`) |
| `QUBO_REVALIDATE_SECRET` | Verifies publish hooks |
| `QUBO_GOOGLE_PLACES_URL` | qubo-api: another address for the Google Places API, for tests |
| `STORAGE_DIR` / `STORAGE_ENDPOINT`… | Media files: local folder, or an S3-compatible bucket (see `.env.example`) |
| `LEGACY_ASSET_ROOT` | Folder behind `/api/legacy-assets/*` |
