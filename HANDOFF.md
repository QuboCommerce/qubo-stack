# Qubo Stack — Handoff

> Entry point for any new chat session. Read this before making changes.
> Last verified: 2026-09-30.

## What this is

**Qubo Stack** is a self-hosted, multi-site business platform built for
Mostapha Hilal (aka Wooster), who runs two businesses:

| Business | What it sells | Status |
| --- | --- | --- |
| **HM Froid** | Industrial/commercial refrigeration (since 2008) | Migrating off ShopApplication — **urgent** |
| **TailG Belgium** | Electric scooters | Still on Odoo, **not yet migrated** |

One control plane (`qubo-admin`) manages many **Sites**, Shopify-style
site switching, but fully owned. A Site has a **type** (`store`, `services`,
`business`, `editorial`, `custom`) — the preset it was created from; both
HM Froid and TailG are `store` sites. A fridge and an e-scooter are ~98% the same
product shape, so a single catalog/variant/pricing model serves both.

- **Repository:** https://github.com/QuboCommerce/qubo-stack (push via SSH)
- **Live legacy site being replaced:** hmfroid.be

## Architecture

```
qubo-stack/                     Turborepo + pnpm workspace
├── apps/
│   ├── qubo-admin/             Next.js 16 control plane (:4000)
│   └── qubo-storefront/        Next.js 16 storefront for every site, resolved by host (:3000)
├── packages/
│   ├── api/        @qubo/api   qubo-elysia: Elysia on Bun, auth + tenancy (:3333)
│   ├── db/         @qubo/db    Drizzle schema + client (PostgreSQL)
│   ├── shared/     @qubo/shared Zod validators, utils, constants, site-url/admin-url helpers
│   ├── protocol/   @qubo/protocol instance ↔ Portal ↔ Cubicles schemas (own version)
│   ├── stylekit/   @qubo/stylekit themes: palette → schemes → CSS vars, Palette Doctor
│   ├── blocks/     @qubo/blocks  schema-first Puck block library + render/editor configs
│   ├── studio/     @qubo/studio  server services: documents, revisions, themes, translations, pages
│   ├── realtime/   @qubo/realtime platform event bus: Postgres outbox + LISTEN/NOTIFY → SSE
│   └── storefront/ @qubo/storefront typed client for storefronts → API (pinned to /v1)
├── .changeset/                    Changesets; one fixed version for the product (0.0.2)
├── scripts/                       legacy archive + importer + link-env
├── .zed/                          settings.json + tasks.json
└── docker-compose.yml
```

### Docker topology

| Service | Container | Port |
| --- | --- | --- |
| Database (dev) | shared Supabase CLI stack `react`, database `qubo` | 127.0.0.1:54322 |
| Database (legacy, retiring) | `qubo-postgres` | 127.0.0.1:55433 → 5432 |
| API | `qubo-elysia` | 3333 |
| Control plane | `qubo-admin` | 4000 |
| Storefront (all sites) | `qubo-storefront` | 3000 |
| Edge proxy | Coolify's Traefik, or `qubo-edge` (`--profile edge`) | 80/443 |

Network: `qubo-network`. Compose project name: `qubo`.

### Database: Supabase (since 2026-09-30)

Dev runs on the machine-wide Supabase CLI stack (`supabase_*_react`), in its
**own database** `qubo`, owned by a login role `qubo`. Isolation comes
from Postgres itself: `CONNECT` on the database is revoked from `PUBLIC`, so
Supabase's API roles (`anon`, `authenticated`, `service_role`) and PostgREST
cannot reach it — PostgREST only serves the `postgres` database. Drizzle owns
`public` inside `qubo`; nothing else writes there.

Production gets its own VPS with a dedicated self-hosted Supabase; the same
database-per-project layout applies. `qubo-postgres` stays in compose until
that cutover. Files don't use Supabase Storage: `@qubo/storage` writes to local
disk (`STORAGE_DIR`, the compose `media` volume) or any S3-compatible bucket
(`STORAGE_ENDPOINT`), see decision 22.

## Running locally

```bash
cp .env.example .env          # then fill values
pnpm install                  # postinstall links root .env into each app
# Database: the shared Supabase stack must be running (`docker ps | grep supabase_db_react`)
pnpm dev                      # admin :4000, storefront :3000
```

In Zed, use the command palette → `task: spawn` for dev/build/db/docker tasks.

### Env loading — important

Next only reads `.env` from its own app directory, and `@next/env` resets
`process.env` to a cached `initialEnv`, which silently wipes anything loaded
from `next.config.ts`. So `scripts/link-env.mjs` symlinks the root `.env` into
each app on `postinstall`. If env vars go missing, run `pnpm setup:env`.

`@qubo/db` throws on a missing `DATABASE_URL` rather than silently
connecting as the OS user.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, RSC, Server Actions) |
| Package manager | pnpm 10 (workspace protocol) |
| Monorepo | Turborepo |
| ORM | Drizzle + postgres-js |
| Database | PostgreSQL 17 |
| Auth | Better Auth (self-hosted) |
| Server state | TanStack Query v5 |
| Forms | TanStack Form + Zod 4 (Standard Schema, no adapter) |
| UI | Tailwind v4 + shadcn/ui (new-york) |
| Payments | Stripe (cards, Bancontact, Apple Pay) |
| Proxy | Traefik v3 (HTTP provider fed by the API) |

## Database

~48 tables in `packages/db/schema/`, including `organization`,
`organizationMember`, `site`, `siteDomain`, `siteSettings` (multi-tenancy), `customerGroup`
and `priceList` (B2B reseller pricing), and `legacySystem`/`legacyId`
provenance columns so imports stay idempotent.

**Variant model:** `ProductOption` (dimension, e.g. "Capacity") →
`ProductOptionValue` ("400L") → `ProductVariant` (the sellable SKU, with its
own price/stock/barcode). `product.basePrice` is the default; a variant
`price` is a nullable override.

### Current data (restored and verified)

| Table | Rows |
| --- | --- |
| product | 3949 |
| product_variant | 3949 |
| product_image | 3946 |
| site_customer | 2263 |
| price_list / customer_group | 2 / 2 |
| **category / product_category** | **0 — see gaps** |
| order | 0 (history intentionally not migrated) |

## Known gaps — read before planning work

1. **No category tree.** `category` and `product_category` are empty. This is
   *not* an importer bug: the ShopApplication export
   (`.private/reference-material/hmfroid-full-productlist.txt`, not in git) has no category
   column at all — only reference, name, VAT, two prices, image, stock, colour.
   The tree **is recoverable**: `.private/legacy-archive/2026-09-18/admin/
   admin_articles_rubriques.php.html` holds 648 hierarchical entries
   (`FROID COMMERCIAL` → `Armoires réfrigérées négatives`, `CHAMBRES FROIDES` →
   `Monobloc positif`, …). Mostapha's whole business is fine-grained
   subcategories, so this is high priority.
2. **216 products missing.** 3949 of 4165 imported; 1172 duplicates collapsed,
   30 invalid. Admin reported 3174 active + 991 inactive.
3. **No product descriptions or brands** in the source export.
4. **`qubo-admin` has a real shell but little CRUD yet.** Site-scoped routes
   (`/[site]/…`), capability-driven sidebar, ⌘K palette, dashboard, paged
   products/customers, orders, themes and settings hub, and the Studio editor
   (`/[site]/studio/…`: Puck canvas, view picker, autosave, publish, history,
   Add-section modal with live thumbnails, Theme panel), media library. Still missing:
   variant builder. Unbuilt
   sections render a "roadmap" placeholder via `app/[site]/[...rest]`.
5. **Legacy admin password was shared in chat** — rotate it.

## Key decisions

1. **Next.js over TanStack Start** — TanStack Router/Start is incompatible with
   the App Router. Query + Form are used as add-ons.
2. **Drizzle over Prisma** — lighter, no generate step, better Docker cold
   starts. (Prisma was briefly considered and rejected.)
3. **Better Auth over Clerk** — self-hosted, no per-user cost, owns the data.
4. **Stripe, not a payment CMS** — Stripe holds card data; we own catalogue,
   customers, orders, content.
5. **No Shopify** — ShopApplication's repricing is exactly the dependency risk
   being escaped. Same argument applies to any hosted CMS.
6. **Odoo is being dropped entirely** for TailG, too complex for the need. *Update
   2026-11-20:* that is the end goal, not the current state. TailG stays on its own
   Next.js app with Odoo for orders, invoicing and Peppol until Qubo commerce can carry it;
   the migration is planned but too early.
7. **Puck (MIT) for page building** — persist versioned block JSON, never
   generated React source. AI should emit validated block trees from approved
   component schemas; executing merchant-authored React in the panel is a
   security and deployment hazard.
8. **`qubo-elysia` owns tenancy** — three consumers (admin + two
   storefronts) share tenancy and pricing rules. The acting site comes from the
   `x-qubo-site` header (admin switcher) or the request hostname
   (`site_domain`). If storefronts keep direct DB
   access "just for reads", the API becomes decorative and you get two sources
   of truth.

9. **Studio blocks are schema-first and self-styled** — every block is declared
   once with `f.*` fields (Zod schema, Puck field, JSON Schema for AI,
   translations, blueprint tokens all derive from it). Blocks ship their own CSS
   (`blockCss`, emitted by `ThemeStyles`) driven by StyleKit CSS variables, so
   a document renders identically in the Studio iframe and any storefront
   without depending on the host app's Tailwind. Defaults are filled at render
   time, so sparse/AI-written props never crash. Rendered by
   `apps/qubo-storefront` (see `docs/storefront.md`).
10. **StyleKit roles are semantic** — `accent` is a fill (paired with
   `onAccent`); `accentText` is accent used as text (eyebrows, highlights) and
   falls back to `link`. Schemes reference palette tokens only.
11. **Admin URLs are site-scoped** — `/{siteSlug}/products` etc. Layout calls
   `requireSite(slug)` (membership check → 404). Server actions receive the
   slug via a hidden `site` input and call `requireSiteFromForm`. Navigation is
   derived from `site.capabilities` (`lib/navigation.ts`), so a services site
   never sees Orders/Products. Pages use `<Page width>` tiers and
   `@container` queries; breakpoints go up to `5xl` (3440px ultrawide).
12. **Admin route groups** — `app/(app)` holds the admin (its own root layout +
   `globals.css`); `app/(canvas)` is a bare root layout used for iframed block
   previews (`/canvas/{site}/{BlockType}?preset=&mode=blueprint&theme=`), so
   storefront blocks never inherit admin CSS. The block library
   (`/{site}/online-store/blocks`) and inspector render through it.
13. **Settings pattern** — two-pane shell (`components/settings/*`): the list
   is the index on phones, a sticky sidebar from 52rem container width. Pages
   use `SettingsGroup` (annotated layout ≥72rem) + `Surface`. Editable pages
   wrap fields in `SettingsForm` (useActionState, Shopify contextual save bar,
   ⌘S, discard, beforeunload, read-only for non OWNER/ADMIN). Its dirty
   tracking uses native input/change listeners because `form.reset()` bypasses
   React's value tracker. Section list lives in `components/settings/sections.ts`;
   unbuilt sections render a placeholder via `settings/[section]`.
14. **Studio services** — `@qubo/studio` owns every Studio rule (site
   scoping, optimistic `draftVersion`, migrate→validate on save, publish
   revisions, restore/rollback, asset usage, translation staleness). The admin
   calls it from server actions; `packages/api` exposes the same services at
   `/v1/studio/*` (admin, `If-Match` → 409) and `/v1/render/*` (anonymous storefront
   reads: published docs + locale overlay, `theme.css` with ETag, signed
   `?preview=` tokens). Drafts accept prop-level warnings; publish is strict.
   Integration tests (`pnpm --filter @qubo/studio test`) build a throwaway
   org and delete it via cascade.
15. **Theme editing lives in the Studio** — the left rail's Theme tab
   (`components/studio/theme/*`, or `studio?panel=theme`) edits the theme
   *draft* next to the live canvas: palette tokens (OKLCH editor, lock,
   "used by", safe rename), named schemes per mode with mixes, light/dark
   strategy (collapse/expand), typography, radius/buttons/shadows, motion,
   spacing, flavor, and the Palette Doctor with jump-to-fix. It has its own
   undo history (`useThemeEditor`; top-bar undo/⌘Z follow it while the panel is
   open) and autosaves through the same `useDocumentSync` as pages. Publish is
   combined: theme first, then the page. Theme "unpublished" is compared after
   `ThemeSchema` defaults, so authored vs. normalised copies match.
   Fonts may declare `weights` (set from the admin font catalog);
   `googleFontsUrl` snaps requested weights to them, so a family without 700
   can't fail the css2 request.
16. **Realtime = Postgres outbox + SSE** (`@qubo/realtime`, no Redis/WebSocket
   server). `publish()` inserts into `platform_event` and `pg_notify`s the id in
   one statement (NOTIFY caps payloads at 8 kB); one LISTEN connection per process
   fans out to subscribers. Events carry `siteId`/`orgId`/`userId` scope and are
   filtered per audience. Rows live 7 days: SSE resumes from `Last-Event-ID`
   or `?since=`, and an older cursor gets `event: reset` (the client refetches).
   The admin mounts it at `/api/events` (same-origin session cookie; ADMIN/STAFF
   only) and `/api/events/poll` (JSON fallback the client switches to after
   repeated SSE failures). Server actions call `lib/events.ts` (`emitEntity`,
   `emitDocumentPublished`, `emitThemePublished`), which never throws. Read-only
   pages add `<LiveRefresh tables={[…]}/>` to debounce `router.refresh()` on
   other users' changes; forms do **not** auto-refresh (conflicts are
   p3-form-conflicts). New event types go in `packages/realtime/src/index.ts`.
17. **Presence is in memory, never stored.** Each tab POSTs `/api/presence`
   (route, document, selected block, focused field; debounced 2 s, heartbeat
   30 s visible / 60 s hidden, `sendBeacon` leave on pagehide). `createPresence`
   keeps entries per process with a 90 s TTL and broadcasts the site's full
   snapshot as the *ephemeral* `presence.changed` (`hub.broadcast`: no row, no
   id, not replayed). The focused field is picked up automatically from
   `focusin` on any named control inside a `<form>` (override with
   `data-presence-field`). UI in `components/presence.tsx`: `PresenceStack`
   (top bar), `RowPresence path` (index rows), `FieldPresenceOverlay` (mounted
   by `LiveEvents`), `DocumentPresence` + `BlockPresenceOverlay` (Studio; drawn
   inside Puck's iframe with inline styles). Multiple admin processes would each
   see only their own tabs; fine on one VPS, a shared store is the scale-out step.
18. **Sessions are tracked per device and signing in again asks before kicking.**
   Better Auth's `session.create.after` hook writes a `session_device` row
   (parsed UA, IP, geo city; no FK so ended rows survive the session delete).
   `cookieCache` is **off** so a deleted session is rejected immediately. After
   sign-in the form calls `/api/sessions`; if another device was active in the
   last 30 min it offers "Sign out that device" (`/api/sessions/takeover`) or
   Cancel (signs the new session out), so it never kicks without asking. `endSession`
   emits `session.revoked` (`reason: takeover|revoked`) to that user; the
   ended tab shows a blocking dialog, and the sign-in page explains why via
   `endedNotice`. Settings → Security & sessions lists devices with revoke.
   Geo is `@qubo/geo`: a local DB-IP Lite mmdb (CC BY 4.0, attribution shown),
   no external calls. Refresh monthly with `pnpm --filter @qubo/geo update`;
   path `$QUBO_GEO_DB` or `.private/geo/dbip-city-lite.mmdb`. Missing DB →
   locations are just blank. Storefront → admin one-time handoff tokens are
   deferred to p4-domains.
19. **Forms merge instead of overwriting.** A form renders with `base` (its
   values as the server produced them, from `lib/form-specs.ts`) and posts it
   as hidden `_base`. The action loads the current row and calls `reconcile`
   (`lib/merge-server.ts`): it does a three-way merge per field. Fields only they changed
   are folded in silently, and fields both changed return `{ conflict }`, which
   `SettingsForm` shows as `MergeSheet` (keep mine / use theirs per field). The
   write is a CAS on `updated_at` (`unchangedSince`, ms-truncated). With
   `watch={{table,id}}` a clean form `router.refresh()`es and remounts on
   `entity.updated`; a dirty one keeps its original base and shows a
   "saved changes · Review" banner (`_preview=1` = dry-run merge). No `version`
   columns: the base snapshot catches strictly more and needs no migration.
   New form = add a `*Values`/`*Spec` pair, pass `base`/`watch`/`noun`, call
   `reconcile` before validating. Wired: product, category, site general.
20. **Studio: one editor, live followers.** A Studio document has a lease
   (`studio_lease`, `lib/lease.ts`, `POST /api/studio/lease`): the first tab to
   open it edits, and the others follow read-only (Puck `permissions` all false).
   The holder renews every 10 s (TTL 30 s) and releases on pagehide. A freed lease is taken
   by whoever is still there. "Request edit" toasts the holder (Give control /
   Keep). The lease is granted at once if the holder is the same user (other tab), idle
   for 60 s, or gone. The holder streams its canvas as JSON Patch
   (`fast-json-patch`, 200 ms batches) through `POST /api/studio/live`, which accepts only
   the lease holder. Followers apply `document.patched`
   (ephemeral) by `epoch`/`seq` and refetch the in-memory snapshot
   (`lib/live-docs.ts`, per process) on a gap. Handover flushes the holder's
   autosave first. The new holder rebases autosave on the saved draft and keeps
   the live canvas. Spectate: clicking a peer avatar follows their page,
   focused field and Studio block (`components/spectate.tsx`, survives
   the app ↔ Studio switch via sessionStorage; Esc / navigating stops it).
   Not done: theme edits are not leased; they keep the version CAS of
   `useThemeEditor`. No CRDT and no block-level merge in the draft
   `ConflictDialog`, because the lease makes concurrent canvas edits impossible.

21. **Inbox: one conversation model for every channel.** `conversation` + `message`
   (`packages/db/schema/support.ts`, migration 0013 dropped `discussion`) back the
   admin inbox (`/[site]/inbox`, three panes, views open/mine/pending/resolved/all).
   Logic lives in `@qubo/inbox`: pure helpers in `src/index.ts` (limits, honeypot
   `_company_website`, EN/NL/FR field heuristics, rate limiter) and DB/email in
   `src/server.ts` (`submitForm`, `reply`, `updateConversation`). Forms post to the
   storefront `POST /api/forms/:key` (JSON, urlencoded or multipart, no-JS 303
   back to the referer), which forwards to `POST /v1/forms/:key` on the API with a
   signed visitor IP (`@qubo/shared/client-ip`). Unknown keys auto-create a form
   (max 25 per site), honeypot hits are stored as spam but answered ok, and
   e-mail-only forms (newsletter) store a submission without a conversation.
   Replies are stored first and then e-mailed through Resend (`RESEND_API_KEY`,
   `EMAIL_FROM`), and a failure lands in `message.delivery_error`. Notes are internal.
   Events `conversation.created|message|updated` drive `InboxLive` (refresh) and the
   sidebar badge (unread, not resolved). Chat: the `ChatLauncher` block talks to
   `/api/chat*` on the storefront (httpOnly `qb_chat` token, hashed in
   `conversation.visitor_token_hash`, or the customer session) and `/v1/chat*` on
   the API, whose `/stream` SSE filters the realtime hub to that one conversation.
   The stream keeps `visitor_seen_at` fresh; staff chat replies are e-mailed only
   when the visitor has been away for `CHAT_AWAY_MS` (90 s). E-mail in: Resend
   `email.received` webhook at `/webhooks/resend` (Svix-verified, body fetched from
   Resend). Routing: `reply+<conversationId>@EMAIL_INBOUND_DOMAIN`, then
   In-Reply-To/References against `message.email_message_id`, then sender + base
   subject, else `<site-slug>@` opens an `email` conversation. Snooze sets
   `snoozed_until`; `wakeSnoozed()` runs every minute in the API (and lazily on
   the inbox list) and reopens them unread. SLA is display-only (`SLA` in
   `@qubo/inbox`: amber 4 h, red 24 h of a customer waiting). Settings → Inbox
   shows e-mail in/out status and edits each form's name and notify list.
   Attachments: bytes in storage at `inbox/<site>/<conversation>/<file>.<ext>`,
   one `inbox_file` row each; `message.attachments` keeps a display copy
   (`{id, name, size, type}`) so a purged file still shows as "expired". Never
   public: the admin serves `/api/inbox-files/<id>?site=` to site members, the
   API serves `/v1/chat/files/:id` only to the conversation's own visitor and
   never for internal notes. Visitors send up to 3 images/PDFs (10 MB) in the
   same multipart request as the text, so nothing is uploaded before a
   conversation exists; those expire after 30 days unless staff "Keep" them.
   Staff uploads are drafts (`/api/inbox-files`, a route handler since actions
   cap bodies at 1 MB) claimed by the reply they're sent with; abandoned drafts
   go after a day. `purgeInboxFiles()` runs hourly in the API. E-mailed replies
   carry their files as Resend attachments (25 MB budget). Received e-mail:
   files are downloaded from Resend's attachment list and checked like uploads;
   small inline images (signatures) are skipped and anything unsupported is
   listed as "Not imported". "Save to media library" copies a file into the
   org's library. Not built yet: form file fields, cross-site inbox (planned
   for the site switcher), portal tickets, typing indicators.
22. **Media library: one per organisation, served by our own apps.** `asset` rows
   belong to the org; `site_id` is the uploading site, null = shared by every site
   of the org. Not per account: an org is the billing and legal unit and published
   sites never move between orgs. `@qubo/storage` picks the driver (disk when only
   `STORAGE_DIR` is set, S3 via aws4fetch when `STORAGE_ENDPOINT` is), sniffs file
   content against the extension, and keys files `media/<org>/<asset>.<ext>`. The
   key has no site, so sharing a file never changes its URL. Admin and storefront
   both serve `GET /api/media/<org>/<asset>.<ext>` (immutable cache, nosniff,
   sandbox CSP so SVG can't script). Uploads go through `POST /api/media-library`
   (route handler: server actions cap bodies at 1 MB). QuickPick
   (`components/media/quick-pick.tsx`) is the browser on `/[site]/media` and the
   picker dialog for Studio media fields (`mediaFieldAdapter`) and product
   galleries. `MediaValue` stores `assetId` + `url` (+ width/height), so rendering
   needs no lookup. Usage: Studio indexes documents in `asset_usage`; product
   galleries write `product:<id>` rows. Deleting warns with the usage, drops the
   file from product galleries, and leaves pages with a missing image. Not built
   yet: image resizing/transcoding, blurhash, folders, copying between orgs.
23. **Inbox AI: bring your own key, per organisation, never auto-sends.**
   `@qubo/ai` holds the provider catalogue (OpenAI, Anthropic, xAI, Mistral,
   OpenRouter, any OpenAI-compatible server such as Ollama), prompts and a plain
   `fetch` client for both wire formats; no SDKs. `ai_settings` (one row per org)
   stores the key AES-256-GCM sealed with a key derived from `QUBO_PREVIEW_SECRET`
   (dev falls back to `BETTER_AUTH_SECRET`); rotating that secret means re-entering
   keys. Gate: plan feature `ai` (Starter and up) and the org not locked. Every call
   writes an `ai_usage` row (tokens, no content) for the monthly token budget.
   Triage: the API sweeps every 5 s for open threads whose newest customer message
   is 8 s quiet and not yet read (`conversation.ai.messageId`), max 10 per sweep,
   with per-thread backoff on failures. It writes `conversation.ai`, replaces one
   `ai:<category>` tag, adds `spam` (never resolves), and only ever raises priority.
   Drafts: "Draft with AI" fills the composer from the last 20 public messages,
   the customer's last 5 orders, up to 5 products ranked by matching terms (ILIKE,
   triage-named products weigh double) and the site's `ai_instructions`. Custom
   server URLs are fetched from our server: set `AI_PRIVATE_URLS=deny` on shared
   hosting. Not built yet: pgvector RAG (prod image lacks it; Anthropic has no
   embeddings), auto-replies, the Puck editor assistant.
24. **Sites and organisations are created in the admin; a site is born complete.**
   The site switcher is a mega menu (`components/shell/site-switcher.tsx`): one
   section per organisation the user belongs to, empty ones included, with
   OpenGraph-style cards whose thumbnail is painted from the site's active theme
   (`lib/shell.ts` resolves background, primary and text through stylekit), an
   unread badge that deep-links into that site's inbox, a "View site" chip, and a
   lock veil for sites outside the plan. Layout: stacked list under 4 sites, two
   columns at 4, three at 6; search appears above 5. The footer shows plan usage
   and the two create buttons; when a quota is full the button becomes a lock
   that links to Settings → Qubo Portal. Provisioning lives in `@qubo/studio`
   (`provision.ts`): `createOrganization` makes the caller OWNER;
   `createSite` runs one transaction that inserts the site with the preset's
   capabilities, `site_settings`, one primary locale, every template of the preset
   as a published document with revision 1, header and footer section groups, an
   active built-in theme picked by site type (store and custom: Smossie,
   services and editorial: Lumé, business: HM Froid) and the `contact` form.
   Slugs are derived from the name and de-duplicated with `-2`, `-3`. Server
   actions in `app/provision-actions.ts` re-check `access()` quotas and that the
   user manages the target organisation; the site count is the real ceiling
   across all organisations, not per organisation. Not built yet: delete site,
   logo upload during creation, cross-site inbox.
25. **Custom domains are self-service; Traefik learns them from the API.**
   Settings → Domains connects a domain (`app/domain-actions.ts`), enforcing
   `customDomainsPerSite` from the plan and one site per hostname. `@qubo/domains`
   holds the rules: `parseDomain` (pasted URLs, IDN, rejects IPs, public suffixes,
   `qubo.`/`preview.` and the platform base), the records each domain needs
   (A for the host, TXT `_qubo-verify`, recommended `www` and `qubo` CNAMEs),
   per-record grading against public resolvers (`ok`, `missing`, `wrong`,
   `proxied` for Cloudflare orange cloud, `ipv6` for a stray AAAA) and DNS
   provider detection from nameservers with panel paths for about 20 hosts. The
   API sweeps due domains every 15 s (`next_check_at`: 30 s for a fresh domain,
   backing off to 12 h; verified ones every 6 h) and publishes
   `site.domain.changed` on any status change, so the page updates live. A domain
   is verified the first time the A and TXT records hold and is never
   un-verified by a later failed check. `GET /v1/edge/traefik` (optional
   `QUBO_EDGE_TOKEN` as `?token=`) returns routers for every verified domain
   plus its `qubo.`, `preview.` and `www.` hosts (www redirects to the apex),
   the platform subdomains, and `qubo.<ip>.sslip.io` as the install-day admin
   address until a first domain is verified. Coolify's proxy polls it
   (docs/VPS.md); `docker compose --profile edge` runs a standalone Traefik
   for servers without Coolify. Caddy is gone. Each domain has a login-free
   setup link (`/dns/<token>`, revocable) for whoever manages the DNS. Gaps:
   the portal does not yet map organisations to server IPs, removing a domain
   leaves its certificate in the edge store until it expires, and only
   `QUBO_SERVER_IP` (or the resolved public URL) decides which IP is correct.
26. **Agent skills are vendored, plans live in `docs/plans/`.** General skills
   are copied into `.agents/skills/` as plain files (MIT, upstream LICENSE kept
   per folder): Matt Pocock's grill-me, grilling, tdd, diagnosing-bugs,
   code-review, pr, codebase-design, improve-codebase-architecture,
   domain-modeling, to-tickets, handoff, writing-for-agents and prototype;
   blader's humanizer; elayadesign's landing-page-design, rewritten so visual
   values defer to the theme. Issue-tracker driven skills (triage, to-spec,
   wayfinder) are skipped: tickets are rows in `docs/plans/*.md`, decisions are
   here (`docs/agents/issue-tracker.md`). `qubo-design-language` holds the
   concept tree from `docs/plans/design-system.md` and the taste review.
27. **Design language is theme data plus a few field kinds (ds1).** New concepts
   land as a theme section with built-in presets and defaults (`brand`,
   `surfaces.gradients`, `decor`, `effects`, `motion.transitions`,
   `motion.nav`), so saved themes keep parsing, and blocks reference presets by
   id through `f.preset(kind)`, `f.decor(of)`, `f.duration`, `f.easing`.
   Anything coloured by a preset is compiled as a selector rule on the element
   (`[data-gradient=id]`, `[data-decor=id]`, `[data-effect=id]`), never a root
   variable, because role vars change per scheme. Decor ranges are character
   offsets keyed by the hash of the exact text they were picked on, so each
   locale keeps its own and edited text falls back to the `match` phrase.
   Marks are inline SVG revealed with a clip-path wipe on a timer:
   `pathLength` breaks under `vector-effect: non-scaling-stroke`, and a view()
   timeline never finishes for above-the-fold heroes. Blocks now also apply
   `migrate` steps at render, since published documents are not re-saved.
   Aurora avoids `filter: blur` (raster glitches and cost). Native page
   transitions are `motion.transition = "native"` (`@view-transition`);
   overlay presets and the snow/particles canvas arrive with the ds3 runtime.
28. **One runtime drives the studio previews and the storefront (ds2).**
   `@qubo/blocks/runtime` holds the transition overlay (`createTransition`,
   `previewTransition`, WAAPI, fixed or contained scope) and the effects canvas
   (`startEffect`, colour read from the canvas's computed `color`, paused off
   screen and on hidden tabs, one still frame for reduced motion). The theme
   panel's Test buttons call the same code the ds3 islands will, so a preview
   cannot drift from production. Theme pages (Brand, Gradients, Word
   highlights, Effects, Transitions with menu motion) preview inside
   `ThemeScope` with the compiled CSS. The Puck field sidebar has no theme CSS
   (the canvas is an iframe), so field swatches use resolved colours and the
   "Highlight words" dialog renders its own `ThemeStyles`. That dialog lists
   every locale's text (`localeTextsAction`), picks whole words with
   `Intl.Segmenter`, merges neighbours into one range and offers to drop ranges
   whose text hash no longer matches.
29. **Sites run one framework-free runtime island (ds3).** The storefront
   mounts `SiteRuntime`, a thin client wrapper over `startSiteRuntime` in
   `@qubo/blocks/runtime`, and passes it only `brand` and `motion` (with the
   one active transition) via `runtimeTheme`, so the palette never ships twice.
   It starts snow/particle canvases, pauses below-the-fold decor draw-ins
   until they scroll into view, and switches on a scheduled site-wide effect
   (rendered hidden by `ThemeRoot` with `data-effect-schedule`, so cached
   pages stay correct across the date window). Overlay page transitions work
   across full page loads: a click covers, the computed cover colour goes to
   `sessionStorage`, and an inline `<body>` script on the next page paints the
   same colour before first paint, then the runtime swaps in the real overlay
   and uncovers after `load` and `minVisible` (capped at 2.5 s; a CSS fallback
   fades the cover if JS never runs). Back/forward cache restores uncover.
   `native` stays pure CSS (`@view-transition`). No animation library was
   added: WAAPI and CSS cover every current preset. Brand favicon/mark and
   sharing image feed `viewMetadata`. Known gap: preview hosts render draft
   documents with the published theme.
30. **Header menus are native popovers (ds4).** `SiteHeader` has five layouts
   (`bar`, `bar-mega`, `sidebar`, `sheet`, `fullscreen`) plus a small-screen
   menu kind (`drop`, `sheet`, `fullscreen`) and a side (left, right, top,
   bottom). Every menu panel is a `popover` opened by `popovertarget`, so it
   opens, closes, light-dismisses and sits in the top layer with no
   JavaScript; this replaced the `<details>` mobile menu. Enter and leave come
   from `theme.motion.nav` as `data-enter` / `data-exit` on the panel and play
   in CSS (`@starting-style`, `transition-behavior: allow-discrete`), so the
   studio and the storefront need no motion code. Desktop dropdowns stay
   `<details name>` (exclusive accordion). `startNav` in the site runtime only
   adds polish: the circle grows from the menu button, a menu link closes the
   menu before the page cover, Escape and outside clicks close dropdowns, and
   a bar whose links do not fit first drops the search field to an icon and
   then collapses to the menu button (`data-overflow`). The sidebar is a fixed
   rail above 900px and shifts the themed root with padding.
31. **Media modifiers are CSS on a frame (ds5).** Image and Video render a
   `.qb-media-frame` inside the figure that carries ratio, corner radius and
   shape (`mask`: circle, arch, squircle, blob, slant or a custom SVG/PNG via
   `--qb-mask-image`). Circle and squircle fall back to 1:1 when the ratio is
   Original. Parallax and scroll reveal are scroll-driven CSS
   (`animation-timeline`) inside `@supports` and a no-preference motion
   query, so unsupported browsers and reduced motion get a still image. Image
   hovers (zoom, lift, grey to colour, shine) only apply under
   `(hover: hover)`; reduced motion keeps colour only. Card gained `hover`
   (lift, the default and the old behaviour, zoom, border). `startMedia` in
   the site runtime plays ambient videos only while on screen and keeps them
   on the poster under reduced motion. Overlay captions sit inside the frame.
32. **Draft theme on preview, live canvas, page settings.** The `/layout` API
   returns the theme draft when the request carries a preview grant
   (`getLiveTheme(siteId, { draft })`); `/theme` and `/theme.css` stay
   published. The studio canvas runs `startCanvasRuntime` through Puck's
   `overrides.iframe`: a MutationObserver keeps one effect canvas per effect
   element (restart on kind change), re-binds menus and ambient video after
   edits, and shows scheduled effects all year. The toolbar clapperboard plays
   the page's overlay transition in the canvas. Pages carry `transition` and
   `effect` on `root.props` (`""` theme, `"none"` off, or a preset id), hidden
   on header/footer groups. A page transition is used when leaving that page;
   the arrival record names the preset, so the runtime ships every transition
   and the arrival script is emitted when any overlay is possible
   (`mayArriveCovered`). A page that overrides a native-crossfade theme emits
   `@view-transition { navigation: none; }`. A page effect ignores the theme
   schedule.
33. **Studio canvas scroll, languages page.** Puck mirrors the host `<body>`
   classes and stylesheets into the canvas iframe, so the studio body must not
   carry overflow or layout classes (an `overflow-hidden` there froze the
   canvas). Host-only rules go in studio.css scoped with `body:has(.studio)`,
   which the iframe body never matches. The canvas hides its native scrollbar
   (style injected into the iframe head) and `CanvasScrollbar` draws a thin
   bar in the gutter beside the card (inset on phones): shown while
   scrolling, hidden after 2s idle, wider on hover, draggable, click to page.
   The gutter is 11px so it fits the smallest canvas padding (p-3). The
   Languages page reads `studio.translationCoverage(siteId)` (done, stale and
   total per non-primary locale) and says plainly that the storefront locale
   switch and Studio translating are not built yet.
34. **Site recycle bin.** `site.deleted_at` / `deleted_by_id` (migration 0018).
   `@qubo/studio` `trash.ts`: `trashSite` (drafts only, guard in the UPDATE),
   `restoreSite`, `purgeSite` (only rows already in the bin, so a bare id can
   never delete a live site), `purgeTrashedSites` (daily from
   `packages/api/src/server.ts`, `TRASH_RETENTION_DAYS` = 60). Every resolver
   filters `deleted_at is null`: API `resolveSite` (slug header and host join),
   admin `getUserSites`, `servedHosts` (edge config) and the portal quota
   counts. Slug and domains stay reserved while in the bin so a restore is
   exact. Gap: a purge cascades the `asset` rows but leaves the files in
   storage. Live sites cannot be deleted yet (needs the typed-name guard).
35. **HM Froid Inox theme (ds6c).** `packages/stylekit/src/themes/hm-froid.ts`
   replaces the Arctic look under the same `hm-froid` id: cobalt accent,
   `paper` / `plate` / `graphite` / `cobalt` schemes, Barlow Condensed +
   Barlow, radius 3, inset `plate-edge` shadow. Rule: steel is never a flat
   grey; it only shows up through gradients (`brushed`, `polished`,
   `brushed-lines`). Stylekit additions: gradient kind `stripes`
   (`repeating-linear-gradient`, px `size`), built-in `brushed-lines`,
   `Shadow.inset`. Section chrome (`packages/blocks/src/core/chrome.tsx`) has a
   `background.texture` second gradient layer. Admin theme editor: Stripes
   kind with Period slider, Inset toggle. Published to the HM site as theme
   revision 2. Dev quirk: `notifyRevalidate` only works inside qd (env
   injection); scripts run from a shell must POST `/api/revalidate` signed
   with `.qubo/revalidate.secret` by hand, otherwise the storefront serves the
   old theme for up to 300 s.
36. **Structured data and Business & SEO (ds6d).** `site_settings` gains
   `phone`, `email`, `business_type`, `opening_hours` (jsonb rules
   `{days, opens, closes}`), `latitude`, `longitude` (migration 0019); the
   organisation row already held legal name, numbers and address. Admin:
   Settings > Business & SEO (`settings/business`) edits both rows in one
   three-way-merged form (`businessSpec`, hours expanded to seven rows by
   `lib/opening-hours.ts`) and calls `notifyRevalidate`. API `/render/layout`
   returns `seo {title, description}` and `business`; product detail returns
   `metaTitle`, `metaDescription`, `categories`. Storefront `lib/seo.tsx`:
   `siteLd` (Organization + WebSite + LocalBusiness subtype, only with an
   address) in the layout, `productLd` (Offer / AggregateOffer, availability
   from tracked stock) and `breadcrumbLd` on routes. Title rule in
   `viewMetadata`: `<page> | <site title>`, home alone. Nothing is inferred:
   empty settings fields are omitted from the JSON-LD. Known: the old HM home
   still carries an FAQ block with placeholder answers (rebuilt in ds6e), and
   legacy products with tracked stock 0 announce `OutOfStock` (products fix).

37. **Page blueprints and the Pages admin (ds6b).**
   `packages/blocks/src/presets/page-blueprints.ts` is a registry of
   suggested pages (legal-notice, privacy, terms, delivery-payment,
   warranty-service, about, contact, sitemap, faq) with localized title,
   slug and meta description (fr-BE, nl-BE, en), a `starter(ctx)` document
   built with `instantiate()` and a `requires: Capability[]` list.
   `suggestPages()` marks each as available, missing a module, or already
   present (matched by slug only). Admin `/<site>/online-store/pages`
   (`app/page-actions.ts`, `components/pages/*`) lists pages with state,
   Studio link and delete, and shows the suggestions grouped by category;
   locked ones link to Settings > General. `createPageAction` refuses
   locked blueprints server-side and redirects to the Studio. Studio
   `createPage` accepts `data` and `metaTitle`. New `SiteTree` block
   (`more.tsx`, category `site`) is filled by `loadBlockData` from
   `getSitemap()` (pages now carry `title`) plus the category tree when
   `catalog` is on. Nothing is forced: no preset creates legal pages, the
   panel only suggests. Known: no blog entries in the SiteTree yet, pages
   are matched to blueprints by slug so a renamed slug shows the suggestion
   again, created pages exist in the site locale only (translations in
   ds6g), and the Settings link has no `#features` anchor to scroll to.

38. **HM Froid site build (ds6e).** `scripts/sites/hm-froid.ts` is the
   source of truth for the whole HM Froid site: it publishes the Inox
   theme to the active theme row, rewrites the header and footer groups,
   the home / collection / collection list / product / not found
   templates, and creates or overwrites 16 pages (company, trades, legal,
   occasions, rachat, brands, FAQ, plan du site). Rerun it after any copy
   change (`set -a; . ./.env; set +a; bun run scripts/sites/hm-froid.ts`);
   the storefront data cache can lag up to 300 s because the script does
   not carry the `qd` revalidate env. Facts in the script come from the
   plan only (founded 2008, no installation, warranty, delivery table).
   Supporting changes: `CollectionHeader` block (breadcrumb, subtree
   product count, child shelves, `allTitle` for `/collections/all`);
   `SiteHeader` gains `accountLabel` (labelled "Mon profil" button) and
   `stacked` (logo, search and actions on top, menu below; the only way
   eight mega menus fit a 1440 px laptop); `/v1/catalog/categories`
   returns `description` and `productCount`, and `?category=` covers the
   whole subtree because products hang on leaf categories; `tidyName`
   (`lib/names.ts`) sentence-cases shouting category names and
   lowercase product names in titles, cards, crumbs and JSON-LD; the
   Inox palette lost its blue tint (neutrals near zero chroma, graphite
   primary, cobalt only for links, eyebrows and the focus ring). Known:
   product names are fixed cosmetically only (catalogue cleanup is its
   own plan), `/marques` is static because products carry no brand,
   `nos-occasions` and `destockage` are nearly empty so their grids show
   honest empty copy, and the ContactForm `header` default is English
   so every site build must set it.

39. **SteelReveal hero (ds6f): go.** `SteelReveal` (`composable.tsx`) draws a
   two-door steel cabinet in CSS only (theme roles plus white and black
   alpha layers, so it reads as metal in any scheme) and pins it while the
   visitor scrolls: `view-timeline` on the 200vh wrapper, a sticky stage,
   doors on `rotateY` with `backface-visibility: hidden` so they vanish
   past 90 degrees, content rising from inside, an optional photo as the
   interior with a radial vignette for contrast. Scroll length short /
   medium / long, cabinet height, handles, hint label and interior scheme
   are fields. Browsers without `animation-timeline`, reduced motion and
   the Studio canvas (`data-static`) get the open state at normal height.
   The nav runtime publishes `--qb-header-h` for sticky headers so pinned
   sections sit under them. The HM home now opens with it. Known: the
   hero photo is only shown inside the cabinet, the next section follows
   rather than covering the stage, and the sticky stacked header is
   145 px tall on desktop which leaves a 755 px stage.

### 40. Languages: prefix routing and translated slugs (ds6g, 2026-10-06)

Only the language part of a locale is a URL segment. The primary language
serves at the root, every other published `site_locale` under `/<lang>`
(`/nl/...`); `/fr/...` on a French-primary site 308s to the root and an
unknown prefix is a 404. The proxy strips the prefix into `x-qubo-lang`
and `getStorefront` resolves `sf.locale`, `sf.basePath`, `sf.locales`.
Pages in another language are reached by a translated slug stored as
`translation` rows `page:<id>` (`title`, `metaTitle`, `metaDescription`,
`slug`, unique per locale); the primary slug under a prefix 308s to it,
and a translated title wins over an untranslated meta title. Site meta
title and description live under `site:<id>`; the document root title is
now a translatable string (`root.title`) so `<title>` follows the language.
Blocks prefix every link through `localHref` / `RenderMetadata.basePath`;
the header shows a `FR | NL` switch; `<html lang>`, `og:locale`, JSON-LD
`inLanguage`, `hreflang` + `x-default` in head and sitemap (`xhtml:link`)
and per-language robots rules follow. HM Froid ships Dutch for the header,
footer, templates and all pages from `scripts/sites/hm-froid.nl.ts`
(matched on the French text after each publish). Known gaps: catalogue
names and descriptions stay French, `/collections` and `/products` paths
are shared across languages, two-letter page slugs at the root are
unreachable, and the Studio has no UI yet for page-level or site-level
translations (the Languages settings note says so).

### 41. Agent scratch lives in `.scratch/` (2026-10-07)

Agents used to write ad hoc scripts and screenshots to `/tmp` and open
them to check results. Zed's agent follow mode added each file as a
project folder, saved them on the client, and rescanned them on every
reconnect; together with a `/` worktree that walked `/proc` this ran the
dev box out of memory. Scratch now goes to the gitignored `.scratch/` at
the repo root (AGENTS.md hard rule, `qubo-e2e-testing`), so whatever an
agent opens stays inside the open project. Ali opens a window on the
project only, with `node_modules`, `.next`, `.turbo` and `dist` excluded
from scanning.

### 42. Section kits: HM Froid as a Puck replica of a hand-made page (ds6h, 2026-10-07)

Ali iterated the HM Froid landing page with Manus and asked for an exact
replica in Puck. The generic library could not express it (custom grid
rhythms, metal plates, a mega menu with video, a diagonal logo drift), so
Qubo gained section kits: a block family with its own CSS, icons and
runtime, turned on by `theme.kits`. The Manus CSS is ported mechanically
(`scripts/kits/port-css.mjs`: prefix, scope, token mapping, overrides)
instead of rewritten, and the blocks mirror its DOM with every string,
link and image as a field, so the page stays editable and the CSS stays
diffable against the source. Kit blocks are hidden from the Add section
dialog unless the theme turns the kit on. Fixed along the way: the
primary-language `basePath` was `/`, which made every local link a
protocol-relative `//path` (and SEO URLs `//products`); library images
now keep the kit's aspect ratios; kit themes load every declared font
weight. Known gaps: no WebGL shader, about 109 KB of kit CSS inline, kit
media sourced from `ref-material/` at build time. See "Section kits" in
`docs/storefront.md` and 4a in `docs/plans/hm-froid.md`.

### 43. HM Froid go-live polish (2026-10-08)

Before the site goes live, Ali asked for no sideways scrolling on phones,
real icons instead of the arrow glyphs, and a lighter hero wash so the
inox texture shows. Kit sections now clip `overflow-x` (the source's
reveal offsets overflowed on phones, in the Manus original too); library
headings break long words with hyphens, for Dutch compounds such as
"verkoopvoorwaarden". Arrows are lucide icons inside the source's spans.
The hero wash is a Studio field (`texture`: faint, visible, strong)
rather than a CSS edit, defaulting to "visible". The storefront also
tolerates a page without `slugs` (a stale fetch-cache entry from before
the locale work returned 500s). An audit found every HM image already
in the media library; the texture lives on `theme.kits` with no Theme
tab control yet.

### 44. HM Froid in production on Mostapha's VPS (2026-10-08)

Prod for HM Catering now runs on Mostapha's VPS (an OVH box,
the box that also hosts Coolify, tailg.be and the Portal), not on the dev
VPS. It was a one-time copy: the dev database (`pg_dump -n public -n
drizzle` with a postgres:17 client, since the host's is v14), the media
library into the `qubo_media` volume (owned by uid 1001), and the legacy
product images into `~/qubo-data/legacy-products`. On prod the dev
`portal_link` and all sessions were deleted, so the instance is unlinked
(Free plan: TailG Belgium shows as locked until it is linked to
`portal.qubo.by-ali.dev`). Content edits happen on prod from now on; dev
holds a stale copy and is free for test data.

Routing goes through Coolify's Traefik: `docker-compose.coolify.yml`
adds the apps to the `coolify` network, and the proxy's command polls
`/v1/edge/traefik` (backup of the old proxy compose in
`/data/coolify/proxy/backups/`). The code reaches the VPS through a push
remote (`mostapha-prod`, a non-bare repo with `updateInstead`) because
the GitHub token cannot add deploy keys; a key is ready on the VPS.
Nightly `scripts/backup.sh` (03:30, 14 days, DB and media) runs from the
qubo user's crontab; backups sit on the same disk, so an off-box copy is
still a gap.

Two bugs surfaced. Compose passes unset variables as `""`, and the DNS
verifier used `??`, so it had no servers (`ENOSERVER`) and no domain
could verify in any compose install; it now uses `||` (same for
`PORTAL_URL`). Image builds failed on `bun:test` imports, so test files
are now in `.dockerignore`. The old site had no redirects: 3007 legacy
URLs were imported into `redirect` (`legacy_system = 'hmfroid-v1'`):
2558 products matched by SKU ("Référence" on the archived page), 25 to
their old category, 385 categories by `legacy_id`, brands to `/marques`,
info pages to their new slugs, `googlesitemap.php` to `/sitemap.xml`.
For the cutover `QUBO_DNS_SERVERS` points at OVH's authoritative servers
(the A record has a 24 h TTL); remove it from the prod `.env` once the
domain shows Connected.

### 45. Repository public under QuboCommerce (2026-10-08)

The repo moved to the `QuboCommerce` GitHub org (so it can change hands
later) and is public under FSL-1.1-MIT (`LICENSE.md`, licensor Ali
Addas). The ShopApplication product export had reseller prices, purchase
prices and stock levels, so it was moved to `.private/reference-material/`
and purged from every commit with `git filter-repo`; all commit hashes
before this entry changed. Customer content that is already public on the
site (HM Froid page scripts, themes, company and VAT numbers) stays as a
showcase. Product photos were never in git: they sit in a host folder
served by the `legacy-assets` route, not in the media library.

### 46. HM Froid catalogue fixes from Mostapha's feedback (2026-11-20)

Mostapha reported "0 produits" on collection pages, wrong products in
"Armoires réfrigérées négatives" and no intro on "Vitrine". The count was a
code bug: the `productCount` subquery in `GET /v1/catalog/categories` used
`${category.id}`, and Drizzle drops the table prefix in a single-table
select, so the bare `"id"` bound to `product.id` and all 511 categories on
prod returned 0 (the list endpoint was right). The columns are now qualified
by hand, and the storefront hides the count line when the API sends no
counts at all. The negatives were mostly correct: the "Armoire de stockage
inox" products have model codes `UF…` (upright freezers). Only the titles
were vague, so 24 `UF`/`UR` products were renamed on prod ("Congélateur
vertical…", "Armoire réfrigérée…"), slugs and categories untouched, a
before list in the session scratch. Open: `AN40/60`, `ANS40/60` (positives)
and `GUF140` may be misfiled and need Mostapha's confirmation. Category text
has one description field and no NL translation, so intros are French only
for now (known gap). The intros for Vitrine, Froid commercial, Cuisson,
Inox-neutre and Préparation went in by SQL because no admin session was
available, so the admin category form is still untested for Mostapha's use;
catalogue edits show on the storefront after the 5 minute cache TTL. Prod is the source of truth (decision 44); a fresh
import would bring the old titles back.

### 47. Media library links are typed foreign keys (ml1, 2026-11-20)

Plan: `.plans/media-library.md` (one pool, many lenses: Products, Blog, Scratch...). A
lens groups files by what uses them, so the links must be real. Migration 0020 adds
`product_image.asset_id` (FK to `asset`, on delete cascade) and `asset.sha256` with an
`(organization_id, sha256)` index. We chose one FK per owner over a polymorphic
`asset_link(owner_kind, owner_id)` table: Postgres enforces it, deletes cascade, and
joins stay plain. The migration links existing gallery rows whose URL is
`/api/media/<org>/<asset>.<ext>` within the same organisation and drops the old
`product:` rows from `asset_usage`; product usage is now read from the FK, and
`asset_usage` is for page documents only. `setProductImagesAction` resolves
`asset_id` through `galleryAssetIds()` (same-org files only); uploads store the hash.
HM Froid's 3,946 legacy gallery URLs stay unlinked until the ml2 import.
`post.cover_asset_id` comes with the blog lens, since nothing writes `post.cover_image`
yet.

### 48. Legacy product photo import (ml2, 2026-11-20)

`scripts/media/import-legacy-photos.ts --site <slug> [--dry-run|--apply] [--limit N]` copies
the files behind `/api/legacy-assets/<file>` gallery rows into the media library, tags them
`import:shopapplication` and rewrites `product_image.url` and `asset_id`. It is idempotent: a
file whose sha256 already exists in the organisation reuses that asset, and a new asset's id
is derived from (org, sha256), so a failed run recovers on the next one. On prod it runs in a
one-off `qubo-elysia` container (the admin image has no sources); the exact command is in the
script header. Not run on prod yet: it needs Ali's go, a backup first, and about 339 MB of
disk. The admin legacy route still serves from the folder and 301s to the library file when
the folder is not configured; the storefront route is unchanged because it has no DB access.
Byte-identical legacy files keep only the first filename, so the 301 for the others is a 404.

### 49. Media lenses, tags, product cards and variant photos (ml3 to ml8, 2026-11-20)

One pool, many lenses (`MEDIA_LENSES` in `packages/storage/src/media.ts`). A lens is a SQL
filter over the links, never a stored field, so a file shows up wherever it is used:
Products (a `product_image.asset_id` row), Pages (`asset_usage` on a `page` document),
Design (theme `brand.*.assetId` in draft or published, or usage on non-page documents),
Blog (`post.cover_image` URL, until `post.cover_asset_id` exists), Documents (mime not
image or video). **Scratch** is derived: no link and no tag. Uploading never asks where a
file goes; in a linked lens the upload lands in Scratch with a note. Tags (`asset_tag`,
lowercase, 40 chars) are free-form and searched with the filename. Lenses are gated by
capability in `mediaFacetsAction`. The Products lens shows one card per product (ref badge
on the "forehead", first photos, "+N"), searched by name anywhere and by `legacy_id` or
variant SKU prefix; the card opens a sheet that reuses `ProductMedia`, so the editor and the
library write the same gallery. QuickPick takes a `lens` (product media `products`, studio
fields `pages`, brand `design`) and falls back to All when that lens is empty. Duplicate
uploads (same sha256 in the org) return the existing file with `duplicate: true`. md and
json join the allowlist (sniffed; served with nosniff and a sandbox CSP). Migration 0021
adds `product_variant_image(variant_id, product_image_id)`; variants pick from the gallery
only, and `setProductImagesAction` now diffs by URL so row ids, and with them variant
links, survive a reorder. The catalogue API returns `variants[].images` (empty means use the
product photos); the storefront does not switch photos per variant yet.

### 50. Even product tiles, descriptions kept as typed (2026-11-20)

Product card images and PDP thumbnails use `object-fit: contain` on a `--qb-surface` tile
with 6% padding (`packages/blocks/src/library/styles.ts`). Cropping with `cover` cut tall
photos and left white-background JPGs looking larger than transparent ones. PDP description
paragraphs use `white-space: pre-line`, so a single newline (a typed bullet list) shows as a
line break. HM Froid descriptions: the shop export behind the 3,949 products had no
description column, so every product came in empty. The older site export
(`.private/legacy-archive/2026-09-18/exports/products.txt`, tab separated) has HTML
descriptions for 760 of them, matched on `source_snapshot->>'Référence'`; the backfill
converts them to plain text and only fills empty descriptions.

### 51. Promotions: sale prices and discount codes (pr1 to pr7, 2026-11-20)

Admin: **Promotions** (`apps/qubo-admin/app/(app)/[site]/promotions/`, actions in
`app/promotion-actions.ts`). A sale is product level: `base_price` drops and
`compare_at_price` keeps the regular price; ending it moves the regular price back. Bulk
sales pick a category subtree and/or a reference or name prefix and never compound (they
re-price from the regular price). Variant price overrides are not touched. Sale changes call
`notifyRevalidate`, so storefront prices update at once instead of after the 5 minute TTL.

Codes live in `discount` / `discount_condition` (migration 0022). Rules are pure in
`packages/api/src/lib/discount-rules.ts` (tested); `lib/discounts.ts` loads a code and its
categories, including ancestors, so a code on a parent category covers its leaves.
`POST /v1/discounts/check` returns the saving or a reason (`expired`, `used_up`,
`min_purchase`, `not_eligible`, `sign_in_required`, `unknown`). Checkout re-checks the code,
answers 409 `discount_refused` if it no longer applies, and sends Stripe a one-off coupon;
the webhook records `discount_total` from `total_details.amount_discount` and bumps
`used_count` once per session. Real Stripe coupons are untested locally (no key); verify
the first live order. Datetime fields use the site timezone (`site_settings.timezone`).

Storefront: cards show a "−N%" badge when compare-at is above price.
`/collections/promotions` is a virtual collection of products on sale unless a real
category has that slug. The Cart block has a code field (`showDiscount`), a discount line
and a total; HM Froid's French labels are in `seed-hm-froid-commerce.ts`.

### 52. Admin UI translations: English and French (2026-11-20)

The admin uses next-intl without locale routing (`apps/qubo-admin/i18n/`, `messages/{en,fr}/<area>.json`,
skill `qubo-i18n`). English is the typed source (`global.d.ts`), `messages.test.ts` fails when
French loses a key or placeholder. Locale order: `qubo-lang` cookie, then `user.locale`
(migration 0023, set from the user menu by `setLanguage`), then Accept-Language, then `en`.
Server code uses `getTranslations` and `getFormatters()` (`lib/format-server.ts`); client code
uses `useTranslations` and `formatters(useLocale())`. The `(canvas)` preview iframe is not
translated on purpose.

Not translated yet (phase 2): block, field, preset and theme names from `packages/blocks`,
`packages/stylekit` and `@qubo/studio` errors (Puck labels in the Studio), and `formatBytes`
units from `@qubo/storage`. Known cosmetic gaps: inbox filter tabs clip in French, one
promotions form label wraps. Storefront copy stays content driven. Migration 0023 is applied on
prod (2026-11-20).

### 53. Collections and inventory (2026-11-20)

`/products/collections`, `/products/inventory` and `/products/gift-cards` used to 404 because
`products/[id]` caught them. Collections and Inventory are now real pages; Gift cards is out of
the nav (the route still 404s if typed).

Collections (migration 0024: `collection`, `collection_product`) are smart (rules, match all or
any) or hand-picked (ordered `collection_product`). Rules live in `@qubo/db/collection-rules`,
shared by admin preview and API: category (with subtree), SKU (variant sku, `Référence` from
`source_snapshot`, or `legacy_id`), name, brand, price, on sale, in stock, created within N
days. Conditions reference `"product"` by name, so select from `product` unaliased. An empty
smart collection matches nothing. Storefront `/collections/<handle>` resolves `all`, then a
category, then a published collection, then `promotions`, then 404: a category with the same
slug wins and the editor warns about it. API: `GET /catalog/collections`,
`/catalog/products?collection=`; the sitemap lists collections. New sites get a collection
template of CollectionHeader plus ProductGrid; existing sites keep theirs.

Inventory: the Inventory page (search, low/out/untracked tabs, inline quantity, item sheet
with threshold, tracking, supplier, location, adjustments and history) and a Stock card on
the product page (editable for one variant, read-only list for several). Quantity writes are
compare-and-set on the previous value; adjustments never go below 0. History reasons: SALE
(written by the Stripe webhook, reference_type `order`), ADJUSTMENT (reference_type `damaged`
or `note`). Untested with live Stripe. Known gaps: the collection list block and SiteTree show
categories only; CollectionHeader's count wording is the block default (English) until edited.
Migration 0024 is not yet applied on prod.

### 54. Sale prices reach variants (2026-11-20)

The API and checkout price a line by `variant.price` before `product.base_price`
(`packages/api/src/lib/pricing.ts`), and every imported HM Froid product has a variant priced
at the regular price. Sales only moved `product.base_price`, so product pages showed the full
price without a strike-through and checkout charged it. `setSalePrice` and `bulkSale` now move
each priced variant too (same ratio, regular price kept in `variant.compare_at_price`, ending
restores it), and saving the product form copies the price to a lone variant. The 51 products
already on sale on prod were fixed by hand. Multi-variant products keep their own prices on the
product form; edit them per variant.

### 55. Chapters masthead fits small phones (2026-11-20)

The mega menu surface is a grid with rows only, so its implicit column grew to the brand
line's `nowrap` width (489px on a 390px phone once HM Froid renamed itself "HM Catering
Equipment"): Close went off-screen and the menu scrolled sideways. `overrides.css` now pins
the column to `minmax(0, 1fr)`, truncates the brand line, and lets the header wordmark shrink
(smaller type under 420px, ellipsis as a last resort). `styles.ts` was patched by swapping the
appended overrides tail; the port source is not in the repo.

### 56. Admin as an installed app (2026-11-21)

The admin is meant to be added to the home screen. `app/manifest.ts` is per host (name,
`start_url` and shortcuts follow the admin host's site and its capabilities), with PNG icons
rendered from `public/icon*.svg` by `scripts/pwa-icons.mjs` (rerun it when the mark changes;
iOS needs the full-bleed PNG). The root layout is edge to edge (`viewport-fit=cover`,
black-translucent status bar over the dark top bar). Chrome heights are two CSS variables in
`globals.css`: `--qb-top` (top bar plus top inset) and `--qb-tabbar` (bottom tab bar plus home
indicator, `0px` from `md`). Anything fixed to the bottom of the viewport must sit above
`var(--qb-tabbar)`. Below `md` the hamburger is gone: `TabBar` shows Home, the first three of
orders, products, bookings, inbox, content, media that the site has, and More (the full nav
sheet). `public/sw.js` never caches pages or API data: it caches hashed `/_next/static`
assets and serves `offline.html` when a navigation fails; bump `VERSION` to drop old caches.
It only registers in production builds. References were the kyf member panel and the old Lumé
app; neither had a service worker or safe-area handling.

### 57. Inbox lenses, tickets and the rich composer (2026-11-22)

Every conversation is still one `conversation` row with `message` rows; the inbox only changes
how they are grouped and drawn. Lenses live in the URL (`/inbox`, `/inbox/forms`, `/email`,
`/chats`, `/tickets`, optional catch-all `inbox/[[...lens]]`) and filter in `lensFilter`
(`lib/inbox.ts`): a ticket leaves its channel lens and shows only under Tickets. A ticket is a
conversation with `ticket_number` (unique per site, `max+1` under a per-site advisory lock in
`escalate()`, idempotent) and a system message `ticket:<n>` that the UI renders as "Made ticket
#n". `conversation.participants` holds the thread's Cc/Bcc; a reply replaces it only when the
composer sent its recipients row (`recipients=on`), and incoming mail adds its To/Cc minus our
own addresses. `message.recipients` records who a sent mail went to. Staff replies are written
in Tiptap and stored as text plus `body_html` from `docToHtml` (`packages/inbox/src/rich.ts`, an allowlist
of nodes and marks, http(s)/mailto links only); only staff `body_html` is ever rendered, customer
HTML is shown as text. `components/inbox/thread.tsx` picks the renderer per message (form card,
letter, bubble, note, system line); `COMPOSE_EVENT` lets any button focus the composer in reply
or note mode. Room left for later: staff DMs and bot chats are more `chat` lenses, an AI
suggestion strip sits above the composer, and the slash menu is a plain command list. Dev box:
the edge (octopus-dx Traefik, now `v3.6` for Docker 29) runs on this machine again and the dev
database is a plain `qubo-dev-db` Postgres 17 container on `127.0.0.1:54322` (no Supabase); the
seed lives in `.scratch/dev-seed/`. E-mail replies still need `RESEND_API_KEY`; prod has none.

### 58. Inbox as a working surface (2026-11-22)

The inbox page is a full-height app surface (no page scroll): list, thread and, from `xl`, a
context panel; below `xl` the panel opens as a sheet (Info button or `i`), and on phones list and
thread swap. URL state (lens, view, `q`, `sort`, `unread`, `priority`, `assignee`, `c`) lives in
`lib/inbox-shared.ts` because `lib/inbox.ts` is `server-only`; search also covers message bodies
and ticket numbers. Every conversation action goes through `patchConversationsAction` (bulk, zod
checked) and the same `ConversationMenuItems` render as right-click menu, row menu and thread
"more" menu. Messages have their own menu (copy, quote in reply, link, mark unread from here,
delete own note). `conversation.last_read_at` (migration 0026) draws the "New" line; `MarkRead`
marks a thread read when it opens or when its message count grows, never on a bare unread flip,
so "mark unread" sticks while the thread is open (also for another person looking at it). Drafts
live in `localStorage` under `qb:inbox-draft:<id>`; the split Send button posts `after=resolved`.
Constants a server component needs (`statusDot`, `channelIcon`) stay out of "use client" files. Origin icons live once in `components/inbox/icons.ts` (`channelIcon`) and feed the list
`OriginBadge`, the thread toolbar and the sidebar lens entries (`NavLeaf.icon`); a form row's badge
shows the form name and `shortSubject` drops the `<form> · ` subject prefix.
Dev database: now a scrubbed prod snapshot plus Ali's own account (password in
`.private/dev/`); refresh with `pg_dump` on prod, restore into `qubo-dev-db`, then clear
`portal_link`, `ai_settings` and `session`.

### 59. Catalog browsing: pagination, reference search, sized images (2026-11-30)

Driven by HM Froid (about 3,950 products, shoppers look up a reference). `GET /v1/catalog/products`
takes `offset` (max 100000) and `limit` (max 100) and returns `total`; `q` is split into up to 6
words, each matching name, brand, description, `legacyId` or a variant SKU, and the response has
`exact` (a slug) when exactly one product's reference equals `q`. On the storefront a ProductGrid
"follows" the page when its source is `search`, or `collection` without a fixed handle on a
collection page: it reads `?page=` (`pageParam`), fetches with an offset and renders
`.qb-pagination` (links built from `requestPath()`, so the locale prefix and `q` survive). Page 2
and later get `noindex, follow` (`pagedRobots`) unless the document sets robots. The search page
redirects an exact reference to the product with `redirect()` inside `Page` (not inside the
block loaders, whose `.catch` would swallow it). Words live in `library/catalog-words.ts` (en, fr,
nl by locale). The Chapters masthead has `search` (on unless explicitly false) and
`searchPlaceholder` (empty means the locale word), so published documents need no migration.
Admin discount codes use `ProductRefPicker` (search via `searchProductRefs`, paste a list of
references) and `CategoryFilterList`.
Images: `/api/media/<org>/<asset>.<ext>?w=<n>` snaps `n` to `VARIANT_WIDTHS` (160 to 1920), never
upscales, resizes with sharp to WebP when the browser accepts it (else the source format, AVIF
falls back to JPEG), caches under `variants/<org>/<asset>/<w>.<fmt>` and dedupes concurrent
requests; without `w` the original is served (the "HD" link). Blocks call `imgSource(src, sizes)`
from `core/image.ts`, which returns `src` plus `srcSet`/`sizes` for library rasters and passes SVG
and external URLs through. HM product cards went from about 2.4 MB to 123 KB per page.
Dev: `STORAGE_DIR` in `.env` must point at this checkout's `.private/media`; prod media can be
copied read-only with `docker exec qubo-storefront tar -C /data/media -cf - media` over ssh.

### 60. Wooster: a brand site from blocks, and the toolset it needed (2026-12-18)

Wooster (horeca fridges that HM Froid distributes) is a third site in Mostapha's organization,
built by `scripts/sites/wooster.ts` (idempotent: finds the site by slug, dedupes media by file
name, publishes theme, header, footer, home and `/confidentialite`). Theme
`packages/stylekit/src/themes/wooster.ts`. Every gap became a general feature:

- **Intro** (`theme.motion.intro`): a first-visit screen with the logo, exit `fade`, `lift` or
  `doors`, optional seam and gradient. `ThemeRoot intro` renders it only on storefront pages; an
  inline script sets `html[data-qb-intro-seen]` (per session when `remember`) so later views and
  reduced motion skip it. The root class is `qb-intro-screen`: `qb-intro` already belongs to the
  section header intro paragraph, and reusing it hid every header intro (a test now guards it).
- **Glyphs** (`theme.glyphs`): line icons as SVG paths, exposed as `--qb-glyph-<id>` masks and
  picked in any icon field as `glyph:<id>`. Studio has Intro and Glyph editors in the theme panel.
- **Image**: `annotations` (numbered pins; a legend replaces labels when the frame is narrow),
  caption style `plate`, and `blend: multiply` for white-background packshots on tinted surfaces
  (the frame drops its `isolation` so the blend reaches the section). New **Specs** block.
- `.qb-icon` is `width: fit-content` so it follows the stack's alignment instead of centring.
- Headings keep `hyphens: auto` with `hyphenate-limit-chars: 12 5 5`: only long words split.
- `googleFontsUrl` skips library fonts no role uses.

Operational notes: a new site is invisible until its first Publish (`published_at`, one-way,
`apps/qubo-admin/lib/site-ownership.ts`); on dev it was set by SQL, on prod someone presses
Publish. The dev edge (`~/infra/edge/dynamic/dev.yml`) lists site hosts explicitly, so each new
dev site needs its `Host()` added. Scripts only revalidate the storefront when
`QUBO_REVALIDATE_URL` and `QUBO_REVALIDATE_SECRET` are set (take them from `qd env admin`).
Open: wooster.be DNS, vector logo, NL copy, temperatures per model, privacy text confirmation.

### 61. Night mode for dual themes, and transition colours from a scheme (2026-12-19)

- `theme.defaultMode` (`system` | `light` | `dark`, default `system`) picks the mode a dual
  theme opens in. Studio: Light and dark, Main mode. Before this the storefront never passed a
  mode, so dual themes always followed the OS.
- Visitors switch with the SiteHeader `modeSwitch` button (`data-qb-mode-toggle`, runtime
  `runtime/mode.ts`). The pick lives in `localStorage` `qb-mode`; `ThemeRoot rememberMode`
  (storefront only, via render metadata) adds an inline script that sets `data-mode` before
  paint, so reloads and later pages never flash the other mode.
- `compileTheme` emits per scheme tone variables: `--qb-tone`, `--qb-on-light` /
  `--qb-on-dark` (show or hide `data-on` elements such as the dark logo and the switch icons),
  and `--qb-blend-plate`. A scheme counts as dark when its background has oklch L below 0.55.
  On dark schemes, `blend: multiply` images sit on a light plate so white packshots stay clean.
- SiteHeader and SiteFooter take `logoDark`. Transitions take `scheme` so the cover keeps one
  colour in both modes, and a `doors` move (two leaves meeting in the middle).
- Wooster runs `dual` with `defaultMode: light`: in dark, paper becomes navy, the navy band
  becomes the one light band, `deep` stays navy. The site uses the `doors` transition from `deep`.
  Changing the main mode later is the Studio toggle, no data change.
- Intro follow-up: `intro.icon: "auto"` renders the logo and the inverse logo with `data-on`, so
  the cover follows the mode through the tone variables; `intro.grow` eases the brand's `scale`
  over the whole intro; `intro.frequency: "load"` skips the intro when the navigation entry is
  `back_forward` or a non-reload navigation with a same-origin referrer (the overlay transition
  covers those), and plays it on arrival and reload. Wooster uses all three, `defaultMode: system`,
  an intro on `paper` and the doors transition on `stone`. Gradients allow at most 6 stops.

### 62. Corner cards, tap to enlarge and cut-out packshots (2026-12-19)

- Card `look: "corner"` draws the Wooster corner triangle in the top-right of any card: a
  hairline border with a 2px radius, a hairline diagonal and a tinted triangle, from one
  `::before` gradient on a square as wide as the card. Both legs equal the card width and the
  diagonal stays at 45 degrees whatever the card height. The tint is the accent hue lifted to a light, saturated
  blue (`oklch(from var(--qb-accent) 0.6 max(c, 0.11) h / 0.11)`, `color-mix` fallback).
- `compileTheme` adds a tone variable, `--qb-glow`: near white on light schemes, the heading
  colour at 18% in the background on dark ones, mixed in oklab (oklch swings the hue between a
  warm paper and a navy). Corner cards put it as a radial glow behind their image.
- Image `zoom` ("Enlarge on tap", ignored on linked images) renders `data-zoom`.
  `runtime/zoom.ts` opens a modal `<dialog class="qb-zoom">` inside the image's scheme, the
  picture on a padded panel of the scheme background at 50% with a hairline border. The picture
  morphs into it with a view transition (plain swap without support or under reduced motion),
  starts from the file already on screen and then upgrades through the srcset. Any tap (the
  picture included) or Escape closes it, so there is no close button. The Gallery block keeps its own popover `.qb-lightbox`.
- Variant WebPs keep alpha, so a transparent cut-out works on light and dark grounds without
  `blend: multiply`. Wooster's range uses cut-outs (`*-detouree.webp`, made by flood filling
  the white from the edges), corner cards, two columns on mobile and zoom. The hero and the
  BC311 detail use the cut-outs too, without `blend` (the BC311 one also zooms). Its intro no longer draws the seam.


### 63. Beyond the plan means read-only, never closed (2026-12-19)

A site outside the instance's plan used to redirect every admin page to `/locked`, which
read as "pay or lose access" and was also shown for TailG, whose real reason was that it
isn't migrated yet. Now such a site opens normally with a read-only banner. Staff can browse
everything, handle orders and stock and answer the inbox; pages, catalogue, media and
settings can't change. The storefront was never affected and still isn't.

- Admin: `requireSite(slug, scope)` holds the guard, because every page and server action
  passes through it. Server actions (`next-action` header) in the default `"content"` scope
  are refused on a read-only site; `"ops"` (orders, inventory, inbox replies) and `"read"`
  (loaders, searches) pass. The refusal is a `redirect` to `/locked` whose message is the
  translated sentence, so actions that catch errors show the sentence instead of
  NEXT_REDIRECT. Write route handlers call `readOnlyResponse` (JSON 402). The Studio opens
  as a follower (Puck permissions off) and cannot publish.
- API: `assertSiteEditable(actor, site, "read" | "write")`; Studio GETs and stats are reads.
- Bypass (`bypassFor` in `@qubo/portal-client`, `Access.bypass`): dev (`QUBO_DEV=1`) has no
  commercial limits, unless `QUBO_COMMERCIAL_LOCKS=1` to test them; logins in
  `QUBO_OPERATOR_EMAILS` (the instance operator) bypass on prod, so support can always fix
  a site. A role was not enough: both prod accounts have platform role ADMIN.
- The seniority rule is unchanged: the oldest orgs and sites stay inside the plan.
- Free stays at one site. The sting is that extra sites can be looked at but not changed;
  nothing is hidden or deleted.
- Unbuilt stays unbuilt: a site that isn't ready is a draft (unpublished), not a fake plan lock.
  TailG is a draft on prod until its migration.
- Known gap: on a read-only site the forms still look editable; the guard refuses on save.
  Disabling the controls up front is follow-up work. The Portal KB entry `plan-limits` still
  says "locked in the back office" (qubo-portal repo).
- Prod state (2026-12-19): the HM Froid portal account has a Growth `license` row (unbilled,
  2 orgs, 4 sites); Wooster (slug `wooster`, H&M org) was built on prod with
  `scripts/sites/wooster.ts` run inside `qubo-elysia` and published, primary domain
  `wooster.be` waiting on DNS at Easyhost. TailG's `published_at` was cleared (no orders).
  `QUBO_DNS_SERVERS` was removed from the prod `.env` as #44 asked: OVH's servers refused
  every non-OVH zone, so wooster.be and tailg.be could never verify.
  Then it still saw the old Easyhost records: the API's long-lived `Resolver` keeps a c-ares
  query cache (misses too, up to the TTL). `dns()` now builds a fresh resolver per check.

### 64. Parity and regression harness (2026-12-30)

`scripts/parity/run.mjs` captures a reference site, compares a candidate against it, checks our
own dev sites for regressions (`regress`, with `--update` to accept a new baseline) and records
motion clips (`reel`). Targets are JSON files in `scripts/parity/targets`. Pages are split into
regions, each with strict geometry and line-map checks plus a pixel budget; the HTML report
shows reference, candidate and diff. Baselines live in `.scratch/parity` and are local to each
machine, so run `regress --update` on a known good commit before shared block or theme work.
The image budget is 0.7 percent at threshold 0.1, measured on Lumé photos. Known gaps: small
flat colour changes are not detected, Lumé embeds are captured as consent cards,
`playwright-core` is not in the lockfile, and `compare lume` needs a candidate URL until the
Qubo Lumé site exists. Plan for the whole phase: `.plans/lume-00-overview.md`.

### 65. Document command layer (2026-12-30)

Code changes a page through `apply(data, registry, commands, opts)` in `@qubo/blocks` (add, set,
unset, move, remove, duplicate, root): pure, all or nothing, with stable ids and readable
issues. `checkDocument` is the shared policy (slots, lists, choices, sections only at top
level, capabilities, audience) and `outline` gives a short tree for picking ids.
`applyCommands` in `@qubo/studio` loads the draft, applies, saves and writes a labelled
checkpoint in one transaction. `saveDraft` runs the same policy with the audience taken from
the user's role, except `value` and `top-level` issues, which a draft may hold while someone is
editing. Problems and builder values already in the stored draft or published version are
accepted, so older pages stay editable; restore, discard and rollback skip the policy. Site
scripts describe pages with `scripts/sites/lib/build.ts`. Known gaps: `add` merges over
defaults, so a default breakpoint cannot be removed; a merchant who undoes a deletion after
autosave can be refused if the block had custom builder values no accepted version holds;
refusal messages are English and appear only in the save status tooltip.

### 66. Integrations (2026-12-30)

Third-party ids and keys live in `site_integration`, one row per site and kind (migration
0027). Kinds are declared in `packages/shared/src/integrations.ts` (config schema, secret or
not, consent category, hosts) and the form in Settings > Integrations is built from that
schema. A new kind needs a registry entry and its texts in `settings.integrations.kinds`; a
test fails if a text is missing. Server code reads settings through `getIntegration` from
`@qubo/db/integrations`; never pass its `secret` to a client component or API response.
Sealing lives in `@qubo/db/seal` and is shared with the AI keys, so rotating
`QUBO_PREVIEW_SECRET` means entering both again.

### 67. Blog (2026-12-30)

A post is one row in one language, with slugs unique per site and locale and no fallback
between languages (migration 0028). Services live in `packages/studio/src/posts.ts`; the body
is sanitised on save. There is no draft copy, so saving a published post changes the live page
and revalidates the site. `/v1/blog/*` needs the `blog` capability (Settings, General). Drafts
need the site preview header or a preview token whose `documentId` is the post id. Posts are
written at `/[site]/blog`; the editor uses the shared settings form, so Ctrl+S, three-way merge
and live updates work as they do for collections. The body editor is
`components/blog/rich-text.tsx`; it drops text alignment, sub and superscript and figure markup
from imported text once edited. Changing a live post's address creates no redirect.
Categories can be added but not renamed or deleted. Storefront routes and blocks are still to
come (ticket F1b), so sitemap post URLs and the preview link 404 until then.

### 68. Visitor AI assistant (2026-12-30)

Each site can let an assistant answer its live chat, using the organisation's AI provider and
only the entries in `knowledge_entry` (migration 0029; written by staff, or synced from FAQs,
business details and chosen pages; sync never overwrites edited entries). The engine is
`@qubo/inbox` `assistant.ts`; prompt, retrieval and limits are in `@qubo/ai`. It hands over on
request, when it has no answer, when contact details are left, at the answer limit or on
error. A staff reply silences it until staff switch it back on. It needs the `ai` licence
feature and a configured provider; without either the widget is plain live chat. Known gap:
partial answers stream in process, so several API instances would need a shared bus.

### 69. Local business SEO (2026-12-30)

`site_settings` gained `price_range` and `social_profiles` (migration 0030), edited under
Settings > Business & SEO and emitted as `priceRange` and `sameAs` by `siteLd`. Legal name
stays on `organization`. `siteHead()` in the storefront's `lib/seo.tsx` owns the head tags
shared by every page: icons, `mask-icon` (only for an SVG brand mark) and `referrer`. Blocks
can read the business facts from `ctx.metadata.site.business` on the storefront; the Studio
canvas does not set it yet. Meta keywords are deliberately not emitted.

### 70. Six breakpoints and document migrations on read (2026-12-30)

Responsive values have six steps (base, 640, 768, 1024, 1280, 1536), defined once in
`@qubo/stylekit`. A step without a value uses the one below; in commands a bare value means
every width. Documents upgrade through `migrateDocument` on Studio load and storefront read
(neither ran it before); stored rows change only on save. `defineSection` adds the version 2
chrome migration to every section, so a section's own migrations start at 3. The Studio canvas
must have no border, or its media queries miss the breakpoint.

### 71. Fine-tune, the CSS box and the render-root contract (2026-12-30)

Every node has two central props: `tune` (bounded per-breakpoint offset, scale, rotate, sizes,
margins, order, layer, opacity, hide) and `css` (builder-only, sanitised on save and render,
listed by the Doctor). Both are unset by default, so stored documents and storefront HTML are
unchanged. Each block spreads `nodeRoot(ctx)`, or `slotRoot(ctx)` when its root is a slot, and
sections get it in `SectionChrome`. Blocks are registered with Puck `inline: true`, so the
canvas has no wrapper and the root is the layout item in both modes. A new block must attach
the handle on every render path, or it cannot be selected. `nodeCss` compiles tuned nodes into
one `<style data-qb-nodes>` per document. Qubit (the Studio assistant, in the Composer) must pass `deny: ["css"]`.

### 72. Page frame and layered surfaces (2026-12-30)

`theme.frame` decides how sections sit on the page: bands edge to edge (default) or cards on a
canvas, with gutter, gap and radius per breakpoint as a theme step or exact px. Sections
override it with Chrome `shape` (card, band, bare), `corners` and `clip`. Scheme rules set
roles and text colour only; one later rule paints the background and skips
`data-shape="bare"`, so a bare section keeps its text colours over the canvas. The storefront
always sends `viewport-fit=cover` and pads the root by the side safe areas.
`theme.surfaces.presets` holds named stacks of up to six layers (gradient, radial, noise,
sparkle, art), used by id in Chrome `background.surface`, Container `surface` and
`frame.canvasSurface`. `SurfaceLayers` renders each layer as a direct child of the box it
paints, because a wrapper would isolate the blend modes. Surfaces lie under content, so grain
that must cover a card belongs in that card's surface. Known gaps: raster art has no width
variants; "Used in" does not list theme use.

### 73. Type precision and the line composer (2026-12-31)

Line breaks are data next to the text (`f.breaks`), stored as character offsets per breakpoint
and keyed by a hash of the exact text. Each language keeps its own lines, and changed text
falls back to balanced wrapping. A width without breaks follows the smaller one; an empty list
means none from there up. A heading with active breaks is edited in the panel, not on the
canvas. Themes hold text shadows, role italics and an optional fixed size ramp
(`scale.mode: "steps"`). Uploaded fonts are organisation assets plus a `font` row; uploading
the same weight and style replaces the file. Scripts that publish outside `qd` need
`QUBO_REVALIDATE_URL` and `QUBO_REVALIDATE_SECRET`, or the storefront serves cached pages.

### 74. Buttons, header, staged intro, entrances (2026-12-31)

`theme.buttons[]` has gradient fill, border colour, hover shadow, text shadow, press and the
shine effect; `soft` is a new emphasis and Button has `trail`. Scheme colours are set on
`.qb-button`, never on the theme root. `SiteHeader` (version 3) has `position` (static,
sticky, overlay; migrated from `sticky`), hide on scroll, a sliding underline, sheet options
with a footer slot, `collapseAt`, and the page setting `headerTone` for overlay ink. Hiding
and the underline live in `runtime/nav.ts`; header CSS in `library/header-css.ts`. In the
Studio canvas the menu is a plain element, because a popover would cover Puck's selection
frame. The theme intro has two modes: without media, links or stages it stays CSS-only;
otherwise `runtime/intro.ts` runs media, cover, brand exit and reveal and exposes
`data-qb-intro-stage` on `<html>`; `data-qb-intro-seen` remains the signal nudges and consent
wait for. Element entrances (`library/entrance.ts`, `runtime/entrance.ts`) play once in time,
unlike section entrances, which follow scroll. Known gap: intro link labels are not
translatable.

### 75. New blocks: video player, cluster, reviews, tabs, actions, nudges, booking (2026-12-31)

- Video: `serveMedia` answers byte ranges, `HEAD` and conditional requests; uploads up to
  200 MB with a warning over 25 MB; the block has second formats, a minimal player, a loading
  look and an overlay slot. Never run against real ffmpeg; WebKit playback unverified.
- `ImageCluster`: one to four cards; `clusterLayout` is pure and scales by one CSS length.
- `Reviews`: own list, Google, or both. Google content is never stored (API process memory,
  one hour); `AggregateRating` only behind the section's `structuredData` toggle, default off.
- `Tabs`: panels are slots in a list; HTML is stacked panels, `runtime/tabs.ts` makes tabs, so
  print and no-JavaScript show everything. Puck rebuilds slot content whenever the Studio
  re-renders, so runtime DOM state must be restored there as tabs do. `Text` has `numbered`.
- Actions: link kinds `whatsapp`, `maps`, `action` (share, copy, scroll-top, back,
  open-consent, open-chat, install-app) on one action bus; a trigger with no handler hides.
  `SocialLinks`, `ScrollTop`; the `overlay` section group renders on every page.
- `Nudge`: toast, banner, card, modal or sheet; rules are JSON on a closed `<dialog>`
  evaluated by `runtime/nudges.ts`; one at a time, after intro, transition and consent.
- `Booking`: Salonized, Calendly or an address, behind functional consent with a fallback
  link. The Salonized widget needs the company id, not the subdomain.

### 76. Consent, analytics, installable sites (2026-12-31)

`site_settings.consent` (migration 0031) is off by default. When on, `ThemeRoot` renders the
banner closed so pages stay cacheable and `runtime/consent.ts` opens it; the answer lives in
`qb_consent` for 180 days, versioned by category list. Any block that loads third-party content
must use `consentGate(ctx, { category, root }, render)`. GA4 loads only after analytics consent,
never for staff or on preview hosts, and never while the banner is off. Known gap: Google Fonts
stylesheets are not gated. `site_settings.app` (migration 0032, Settings > App) makes a site
installable: manifest and PNG icons per site in the storefront `lib/app.ts`; the `install-app`
action uses the browser prompt where there is one and otherwise opens `InstallSheet` with steps
for that browser; `?install` opens it. Pages have a `kind` (`pageKinds`): `app` drops header,
footer and search listing and adds safe-area padding. No service worker.

### 77. Studio rules learned the hard way (2026-12-31)

Every object or array prop passed to `<Puck>` must keep its identity between renders
(`plugins` always set), and a block must not create component types during render: either one
remounts slot content and drops the focus of text being typed on the canvas. Inline canvas
text drops `text-transform` while focused, because Puck saves `innerText`, which returns text
as drawn; that rule must match `contenteditable`. Lasting check:
`sh .scratch/lume/t3-run.sh node .scratch/lume/inline-edit-check.mjs`. Run parity `regress`
one at a time or from a private output folder.

### 78. Screens with a per-plan quota (2026-12-31)

A `screen` row holds a token, a page, an orientation and the site default (migration 0033).
`/screen/<token>` plays a page of kind `screen` in a frame of exactly 1920 x 1080 or
1080 x 1920, scaled to the TV, without header, footer, overlay, consent, chat or analytics;
`/screen` plays the site's default. The player asks for the version every 30 seconds, which is
also the "last seen" in the admin. `screensPerSite` (Free 1, Starter 3, Growth 6, Agency
unlimited) is optional in the licence with a default of 1 and is checked inside the insert
transaction. Screens over the limit keep playing; their settings are locked. **Release
order:** instances first, then the portal branch `ali/feat-screens-quota` in `qubo-portal`
(pushed, not merged). An instance on older code may reject the new licence and fall back to
Free. Not built: playlists, schedules, QR code, offline caching.

### 79. Studio settings panel, and the assistant's names (2027-01-01)

The fields panel is built from the block registry, not Puck's field list. `core/panel.ts`
holds the model (tabs from `meta.group`, changed values, summaries, search) without React;
`components/studio/panel/**` draws it. Section Chrome fields sort into the same four tabs,
Fine-tune closes Layout, the CSS box is on Advanced for builders. Breakpoint markers and the
toolbar viewport share one state. A new field kind needs a case in `Control`
(`panel/controls.tsx`) and, if its value is not plain, in `isChanged` and `valueText`. Every
control must be disabled or `inert` when read-only. Rich text links are stored as
`page:<slug>` and resolved at render by `core/body-links.ts`. The Studio assistant is not
built yet; its place is the **Composer** and the agent that answers is **Qubit** (design in
`.plans/lume-04-site-studio.md`: one Qubit, threads per document, one run per document,
never publishes). One name per thing: no `v2`, `new`, `old` or `legacy` in names.

### 80. AI providers (2027-01-01)

Providers are entries in `packages/ai/src/index.ts`: request rules plus capabilities
(`streaming`, `tools`). Features check `featureSupport`. OpenAI, Anthropic, Google Gemini,
Meta, Mistral, xAI, Groq, OpenRouter and a custom OpenAI-compatible address are listed;
each was checked against its documentation and a live invalid-key request, never with a real
key. Tool calling, plain and streamed, works for both wire formats; callers using tools must
send `Completion.turn` back unchanged. A saved key is bound to its provider and address.
`AiError.code` maps to `studio.ai.errors.*`.

### 81. Blocks and fields added for Lumé (2027-01-01)

`SiteHeader` measures (logo, bar, links, buttons) are fields that write attributes only when
they differ from the default. `Accordion`, `Table` and `Callout` are element blocks;
`AccordionItems` is the only accordion implementation and `Faq` renders through it. `Tabs`
and `SocialLinks` have a tiles look; the `Gallery` spotlight switches the main picture.
Pictures, videos and cluster cards share `frameFields` (corners, shadow, border); `f.length`
holds a theme step or exact px, and a bare value of a responsive field means every width.
Section cards can override corners and side space and `join` the card above (colour
continues, surfaces restart per section). Theme type steps carry a line height, button
styles a least height and soft strength. `Reviews` has `showSources`, `dots`, `clamp`;
`PostList` a category filter (plain links, filtered views are `noindex`); `ArticleHeader` a
back link; pages a `footer: show | hide` setting. Inline scripts must use `InlineScript`,
because a dynamic `notFound()` is rendered in the browser, where React does not run
`<script>` tags. `{year}` in legal lines breaks regression baselines every January.

### 82. Lumé Laser on dev (2027-01-01)

The second customer site (owner Naim, Lumé Group BV) is built by
`scripts/sites/lume/index.ts` from private content in `.private/lume` (never committed):
theme `lume`, 74 assets, shell, settings and thirteen routes on
`lume-laser.dev.by-ali.dev`. `--only` takes page slugs, template kinds and `posts`. Reruns
are idempotent but overwrite Studio edits. The clinic TV plays the page `clinic-screen`
through the default screen at `/screen`. Parity against the live site is measured with
`node scripts/parity/run.mjs compare lume`; accepted differences are in the `accept` list of
`scripts/parity/targets/lume.json` and in `.plans/lume-deviations.md`, all pending Ali's
approval. Open at the time of writing: header 0.7 to 2 percent off at desktop widths,
phone footer about 1.8 percent, 27 builder CSS boxes across the site, and the dev storefront
running out of memory under page-heavy runs. Nothing of this is on a customer instance yet.

### 83. Norms after the Lumé phase, dev memory, toolbox fixes (2027-01-01)

Norms (extend a helper before writing a second one; the helper table is in the
`qubo-design-language` skill): a measure on a block is `f.length`, stored as `{ step }` or
`{ v, u }`, wrapped in `f.responsive` when it can differ per screen; corners come from
`cornersField` and `cornersCss`; a block's shadow is a theme shadow id, empty for none; sizes
in px, vh or percent use `sizeField` and `sizeCss`; built-in words per language go through
`wordsFor` or `wordsIn`; structured data is written with `JsonLd`; device checks in blocks
live in `runtime/device.ts`; admin forms that write the site settings row use
`saveSiteSettings`, so an older tab never overwrites a newer save; a changed stored shape
gets a new block version, a `migrate` and a test on an old document; names never say old,
new, legacy or v2.

Toolbox fixes: blocks in list item slots are built or refused, never dropped; text on a type
step takes that step's line height through `typeStep`; the canvas is a `flow-root`; sections
have `inset` for full width with side space; headings with fixed breaks are typed on the
page (the Puck field always stays mounted in `.qb-lines`).

Dev memory: React's debug channel in Next 16.3 could copy the same debug entries millions of
times in one render and fill the heap. Storefront and admin turn it off with
`experimental.reactDebugChannel: false` (dev only) and have a 4 GB heap ceiling in
`dev.config.json`. Production builds and the API were measured under load and stay bounded
(about 400 MB over 200 rounds). Remove the switch after moving to Next 16.4 or later.

## Roadmap

- [x] Rename/restructure to `qubo-stack`, push to GitHub
- [x] Zed workspace (`.zed/settings.json`, `.zed/tasks.json`)
- [x] `packages/api` — Elysia on Bun, auth + tenancy middleware
- [x] Multi-storefront seams (`@qubo/storefront`)
- [x] Puck install + `page`/`pageRevision` schema in `qubo-admin`
- [x] Rename `store` → `site` (+ `site.type`), move DB onto Supabase
- [ ] Qubo Studio — Plan A foundation (stylekit, blocks, studio services done; media next)
- [ ] Qubo Studio — Plan B native Studio UI (B1 shell, block library explorer, B2 settings, B4 editor, B5 add-section, B6 theme settings done)
- [x] Generic host-resolved storefront (`apps/qubo-storefront`): SEO, commerce, accounts, maintenance; `apps/hm-froid` deleted
- [x] Panel on `qubo.<domain>`, staff hint cookie + storefront Edit pen
- [x] Version 0.0.2, Changesets, API under `/v1`, `@qubo/protocol` skeleton
- [ ] Rebuild category tree, recover missing products
- [ ] Panel CRUD: products, variants, media, orders
- [ ] Comparison pass against `../../Karima/kyf-moves` (1-year-old panel)
- [x] Self-service custom domains: DNS guide, live verification, Traefik routing
- [ ] Domain/DNS cutover from ShopApplication

## Conventions

Agent guidance lives in `AGENTS.md` (always-on) and `.agents/skills/*/SKILL.md` (loaded on
demand by name). Keep this file for architecture and decisions; put how-to knowledge in a skill.

- Imports: `@/*` is the app root; shared code via `@qubo/db`,
  `@qubo/db/schema`, `@qubo/db/client`, `@qubo/shared`.
- shadcn/ui is installed **per app**, not shared.
- API: public routes live under `/v1` (`API_VERSION` in `@qubo/storefront`);
  `/health`, `/api/auth/*` and `/webhooks/*` stay unversioned.
- Never hardcode hostnames: `siteUrl()` / `adminUrl()` from `@qubo/shared`,
  env `PLATFORM_BASE_DOMAIN`, `ADMIN_SUBDOMAIN`, `PORTAL_URL` (unset = pure self-host).
- Naming: the product is **Qubo**. Packages are `@qubo/*`, apps `qubo-*`, env vars
  `QUBO_*`, CSS classes and custom properties `qb-` / `--qb-` (`CSS_PREFIX` in
  `@qubo/stylekit`). No other prefix or legacy project name may appear in code.
- Every user-facing change gets a changeset (`pnpm changeset`).
- Tailwind v4 CSS-first config (no `tailwind.config.js`); tokens in
  `app/globals.css`.
- Route protection uses `proxy.ts` (Next.js 16 convention, replaces
  `middleware.ts`) — export a named `proxy` function.
- `.private/` holds the legacy archive, customer data and DB backups. It is
  gitignored and must never be committed.

### Branches and PRs (solo mode)

- Work on `ali/<type>-<slug>` (`qd branch new feat my-thing`, from fresh `origin/staging`), open the
  PR with `qd pr` → `staging`. `staging` → `main` releases. `hotfix/<slug>` → `main` (and back to staging).
- `scripts/check-branch-governance.mjs` (CI: `.github/workflows/governance.yml`) enforces the grammar
  and merge direction; `SOLO_MODE=1` (repo variable, default on) allows work → staging without a sprint branch.
- `stale-work.yml` labels PRs idle for 7 days; it never closes anything.
- Owner for `qd branch new` comes from `.qubo/dev.local.json` → `{"owner":"ali"}`.
