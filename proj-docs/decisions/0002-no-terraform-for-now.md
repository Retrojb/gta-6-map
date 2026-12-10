# 0002 No Terraform for this app for now

- Status: proposed
- Date: 2026-12-08 (revised: previously proposed Terraform for an apex → www redirect on `retrojb-gta6-map.com`)
- Research: [Custom domain and DNS on Cloudflare](../research/2026-12-08-custom-domain-dns.md)

## Context
With the app on `gta6.retro-jb.com` (decision 0001), everything it needs from Cloudflare is the Worker and its custom domain, and `cloudflare.config.ts` already declares both. There is no apex to redirect and no other DNS record to create.

`retro-jb.com` is a shared zone. Other things may live in it later (a personal site, email, other apps).

## Options
1. **Add Terraform to this repo now.** Gives plan/diff/drift detection, but there are no resources for it to manage that `cf deploy` doesn't already own. Adds state and a token for nothing.
2. **No Terraform; `cloudflare.config.ts` is the only IaC for this app.** Nothing extra to maintain.
3. **Terraform for the whole `retro-jb.com` zone, in a separate repo.** The right home once the zone has zone-wide records or rules (email, `www`, redirects, WAF). It should not live in this app's repo, since the zone outlives any one app.

## Decision
Option 2 now. Move to option 3 when `retro-jb.com` gets its first zone-wide record or rule. The research note has a v5 Terraform sketch for an apex → `www` redirect to start from.

## Consequences
- `cloudflare.config.ts` + `cf deploy` is the source of truth for `gta6.retro-jb.com`.
- When zone Terraform is set up, it must leave `gta6` alone (see decision 0001) and import any rules already created in the dashboard rather than duplicating them.
