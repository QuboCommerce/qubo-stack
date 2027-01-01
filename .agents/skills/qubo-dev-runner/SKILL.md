---
name: qubo-dev-runner
description: Operating the qd dev runner (ports, hosts, env injection, screen session, logs, restart, doctor) and known Next/Turbopack/screen pitfalls. Use when a dev service must be started, restarted, inspected or is misbehaving.
---

# qd, the dev runner

`scripts/dev/qd.mjs` (shim: `scripts/dev/qd`). Config: `dev.config.json`; per-machine
overrides: `.qubo/dev.local.json` (gitignored). The runner is project-agnostic: the same
file is vendored into `qubo-portal` unchanged. Project env lives in config
(`env` / `envLocal` / `envRemote`, top level or per service) with templates
`{url:svc}`, `{internal:svc}`, `{port:svc}`, `{host:svc}`, `{secret:name}`,
`{sitesBaseDomain}`, `{devSiteSlug}`.

## Ports and hosts

Ports are `<devDigit>0<slot>0`; Ali is digit 4. Slots are the same for every project on the
dev box, so the edge routes never change:

| Slot | Port | Host | qubo-stack | qubo-portal |
| --- | --- | --- | --- | --- |
| 1 | 4010 | `dev.by-ali.dev` | admin | portal |
| 2 | 4020 | `<site>.dev.by-ali.dev` | storefront (all sites) | marketing (`www`) |
| 3 | 4030 | `api.dev.by-ali.dev` | api | api |

Only one project owns the slots at a time: `qd down` in the other repo first.
Supabase Studio is `db.dev.by-ali.dev` (basic auth at the edge).

## Commands

```sh
qd up            # preflight + start all (screen session "qubo", detached)
qd status        # ports, health, public URLs
qd restart web   # respawn one window in place (use: timeout 60 node scripts/dev/qd.mjs restart web)
qd logs admin -f # .private/dev/logs/<svc>.log
qd env api       # exactly what qd injects
qd doctor        # every check with its fix
qd down          # close the session
```

## Pitfalls

- Health paths must not render a page: the hub polls every 3 s, and polling the storefront's
  `/` grew Next dev to 25 GB until the kernel OOM-killed it. Web uses `/api/health`.
- The storefront's dev heap is capped at 4 GB (`NODE_OPTIONS` of `web` in `dev.config.json`; a
  `--max-old-space-size` there wins over Next's default of half the machine's memory). Past the
  cap the process exits and the window restarts it. The runaway itself was React's debug channel
  in Next 16.3, which copied the same debug entries over and over within one render. The
  storefront's `next.config.ts` turns that channel off; Next 16.4 fixes it. A few MB per page
  still add up in dev (React's async tracking). Production builds stay flat.
- A service window restarts its service 10 s after it exits unless a key is pressed; three
  exits within 30 s of starting stop that and wait for a human. The screen session name can be
  set per machine with `session` in `.qubo/dev.local.json`.

- `screen -Q` / `screen -ls` can block forever. Every call has a 5 s timeout; if the hub
  runs old code, kill its PID and send `r` to the hub window.
- Storefront must run `next dev --hostname localhost`, not `127.0.0.1`: Next builds proxy
  URLs as `localhost:<port>` and only treats same-host rewrites as internal when they match.
- Turbopack panic or stale chunks: `rm -rf apps/<app>/.next` then restart.
- A page renders but never hydrates and a `/_next/static` chunk returns 403: the host is not in
  `QUBO_DEV_ORIGINS` (Next `allowedDevOrigins`). `*.x` matches one label only, so `qd` also
  adds `*.preview.<sitesBaseDomain>` for preview hosts.
- Hairpin NAT: test public hosts with `curl --resolve host:443:127.0.0.1 https://host/`.
- Logs show "Rate limiting could not determine a client IP" when hitting a service directly
  instead of through the edge; harmless in dev.
