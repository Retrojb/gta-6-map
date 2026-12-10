# 0001 Serve the app on gta6.retro-jb.com via a Workers Custom Domain

- Status: accepted (config change made 2026-12-09)
- Date: 2026-12-08 (revised: was `www.retrojb-gta6-map.com`, a domain we'd have had to buy; now uses the existing `retro-jb.com` zone)
- Research: [Custom domain and DNS on Cloudflare](../research/2026-12-08-custom-domain-dns.md)

## Context
The app runs on `gta6-tracker.<subdomain>.workers.dev`. We want a proper URL. `retro-jb.com` is already an active Cloudflare zone with no records on the apex, `www` or `gta6` (checked 2026-12-08). The Worker serves both the static app and `/api/*`; there is no other origin server.

Two choices: which hostname, and how to attach it.

## Options

Hostname:
1. **`gta6.retro-jb.com`.** One hostname, no redirect. Leaves `retro-jb.com` and `www` free for other uses.
2. **`www.retro-jb.com`** (or the apex). Shorter, but ties the main domain to this app and needs an apex ↔ `www` redirect rule. Since progress is per origin in `localStorage`, moving the app off `www` later would cost users their progress.

Attachment:
1. **Workers Custom Domain in `cloudflare.config.ts` `domains`.** Cloudflare creates the DNS record and certificate. Applied by `cf deploy`, so it lives next to the rest of the Worker config. Easy to undo (see the runbook).
2. **Workers Custom Domain in Terraform** (`cloudflare_workers_custom_domain`). Same result, but the Worker's hostname lives in a different tool from the Worker, and the two tools could fight.
3. **Route** (`triggers.fetch` with `gta6.retro-jb.com/*`) plus a hand-made proxied DNS record. Routes suit a Worker in front of an existing origin. More parts for no benefit here.

## Decision
Serve on `gta6.retro-jb.com`, attached with `domains: ["gta6.retro-jb.com"]` in the `worker` block of `cloudflare.config.ts`. The Worker config stays the single owner of everything about the Worker, and the rest of `retro-jb.com` stays free.

## Consequences
- Nothing else in the `retro-jb.com` zone (dashboard, Terraform, scripts) may create a record for `gta6`.
- The `retro-jb.com` zone and the `gta6-tracker` Worker must be in the same Cloudflare account.
- Progress saved on `workers.dev` won't appear on the new hostname. Decide whether to turn off `workersDev` and whether to add a JSON import before sharing the new URL.
- Revisit if we add a second Worker or an external origin under the same hostname.
