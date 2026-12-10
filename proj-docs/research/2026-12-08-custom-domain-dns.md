# Custom domain and DNS on Cloudflare

- Date: 2026-12-08 (revised the same day: switched from buying `retrojb-gta6-map.com` to the existing `retro-jb.com`)
- Question: How do we serve the app on `retro-jb.com`, what DNS records and rules does that need, and how do we manage them as code?

## Starting point

- The app is one Worker, `gta6-tracker`, defined in `cloudflare.config.ts` and deployed with `cf deploy` (`cf` 1.0.0). It currently serves on `gta6-tracker.<subdomain>.workers.dev`.
- `retro-jb.com` is already a Cloudflare zone: its nameservers are `randall.ns.cloudflare.com` and `fay.ns.cloudflare.com`.
- Public DNS on 2026-12-08 showed no `A`, `AAAA`, `CNAME`, `MX` or `TXT` records for `retro-jb.com`, `www.retro-jb.com` or `gta6.retro-jb.com`. Check the dashboard too; DNS-only lookups won't show everything (for example records on other subdomains).
- The earlier plan, `www.retrojb-gta6-map.com`, would have needed a new registration (the domain was unregistered, RDAP 404). That's no longer needed.

## How DNS on Cloudflare works

1. **Registration.** A registrar sells you the name. Already done for `retro-jb.com`.
2. **Zone.** Adding a domain to a Cloudflare account creates a *zone*, the container for all records under `retro-jb.com`. When the registrar points the domain at Cloudflare's nameservers, the zone is *active* and Cloudflare answers all DNS for it. Already done.
3. **Records.** Each record maps a name in the zone to something:
   - `A` / `AAAA`: name to IPv4 / IPv6 address.
   - `CNAME`: name to another hostname. Cloudflare flattens a CNAME at the apex, so it works there too.
   - `TXT`: arbitrary text, mostly for verification (email SPF/DKIM, Google Search Console).
   - `MX`: mail servers.
4. **Proxy status.** `A`, `AAAA` and `CNAME` records are either *proxied* (orange cloud) or *DNS only* (grey cloud).
   - Proxied: DNS returns Cloudflare's IPs, so HTTP traffic goes through Cloudflare first. Workers, Redirect Rules, WAF, caching and TLS certificates only work on proxied hostnames.
   - DNS only: DNS returns the real target and Cloudflare does nothing else with the traffic.

## Which hostname

| Hostname | Pros | Cons |
|----------|------|------|
| `gta6.retro-jb.com` (chosen, see decision 0001) | One hostname, no redirect needed. Leaves `retro-jb.com` and `www` free for a personal site or other projects. | Slightly longer than a dedicated domain. |
| `www.retro-jb.com` | Short. | Uses your main domain's front door for one app. Also needs an apex → `www` redirect (below). Moving the app later loses users' progress (see `localStorage` note). |
| `retro-jb.com` (apex) | Shortest. | Same as `www`, plus you'd want `www` → apex. |

The hostname is hard to change later. Progress is saved in `localStorage`, which is per origin (scheme + hostname + port), so moving the app to a new hostname leaves every user's progress behind on the old one. The same applies to the current `workers.dev` URL: progress saved there won't appear on `gta6.retro-jb.com`. Users can carry it over only through **Export JSON**, and there's no import yet.

## DNS record or redirect rule?

They do different jobs.

- A **DNS record** makes a hostname exist and sends its traffic somewhere. Every hostname that should answer needs one.
- A **Redirect Rule** (Single Redirect, ruleset phase `http_request_dynamic_redirect`) runs at Cloudflare's edge on proxied traffic and answers with a 301/302 to another URL. It only sends visitors elsewhere and does not serve content. The hostname still needs a proxied DNS record for the rule to see its traffic.

For `gta6.retro-jb.com` you need only the DNS record, and Cloudflare creates it for you (next section). A redirect rule only comes in if you serve the app on `www` and want the apex to forward to it, or later want short aliases (for example `gta.retro-jb.com` → `gta6.retro-jb.com`).

### Serving the subdomain from the Worker

A **Workers Custom Domain** attaches a hostname to a Worker. Cloudflare creates the DNS record and the TLS certificate, and the record points straight at the Worker. Constraints:

- The zone must be active in the same Cloudflare account as the Worker. Confirm `retro-jb.com` and `gta6-tracker` are in the same account (`cf auth whoami`, and the account shown for the zone in the dashboard).
- The hostname can't already have a CNAME record. `gta6` had none on 2026-12-08.
- Matching is exact hostname, no wildcards. All paths go to the Worker.
- The certificate is covered by Universal SSL for first-level subdomains like `gta6.retro-jb.com`. A deeper name such as `map.gta6.retro-jb.com` would need Advanced Certificate Manager.

Ways to attach it:

| Way | Notes |
|-----|-------|
| `domains` in `cloudflare.config.ts` | `domains: ["gta6.retro-jb.com"]`. Applied on each `cf deploy` (not on Preview uploads). Strings mean production only. |
| Dashboard | Workers & Pages → `gta6-tracker` → Settings → Domains & Routes → Add → Custom Domain. |
| Terraform | `cloudflare_workers_custom_domain` (`account_id`, `zone_id`, `hostname`, `service`). |

A **Route** (`triggers.fetch({ pattern: "gta6.retro-jb.com/*" })`) is the other way to run a Worker on a hostname. It intercepts traffic for a hostname that already has a proxied record pointing somewhere, which suits putting a Worker in front of an existing origin server. This app has no origin server, so a Custom Domain fits.

## IaC options

| Tool | What it manages | Fit here |
|------|-----------------|----------|
| `cloudflare.config.ts` + `cf deploy` | The Worker and its `domains` / routes | Already in use. Covers everything this app needs on `gta6.retro-jb.com`. Doesn't cover zone-wide records or rules. |
| Terraform, `cloudflare/cloudflare` provider v5 (5.30.0 released 2026-12-05) | Zones, `cloudflare_dns_record`, `cloudflare_ruleset`, custom domains, almost the whole API | The standard choice for zone config. Worth it once `retro-jb.com` itself has things to manage (email, other sites, security rules). |
| `cf` resource commands (`cf dns records create`, `cf rulesets rules create`) | Anything in the API, one call at a time | Scriptable, but imperative: there's no plan/diff/drift detection. Fine for one-offs. |
| Pulumi | Same API coverage as Terraform (it uses the Terraform provider underneath) | TypeScript fits the repo, but adds a Pulumi account or self-managed state. More than this needs. |

Rule to avoid fights between tools: **each resource has exactly one owner.** `cloudflare.config.ts` owns `gta6.retro-jb.com`. If Terraform is added for the `retro-jb.com` zone later, it must not declare `cloudflare_workers_custom_domain` or a DNS record for `gta6`, or each tool undoes the other's changes.

`retro-jb.com` is a shared zone that other projects may use. Zone-wide Terraform probably belongs in its own repo, not in this app's repo.

### Reference: Terraform for an apex → www redirect

Only needed if `retro-jb.com` ever serves something on `www` (this app or another site). Not applied anywhere.

Provider v5 differs from the v4 examples you'll find online:
- `cloudflare_record` became `cloudflare_dns_record`, with `content` instead of `value`.
- Nested blocks became attributes: `rules = [{ ... }]`, `action_parameters = { ... }`.
- If rules go through a module variable, declare every rule attribute in the variable's type. Terraform drops undeclared attributes and the plan then shows them being removed.

```hcl
terraform {
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.30" }
  }
}

# Reads CLOUDFLARE_API_TOKEN from the environment. Never put the token in .tf files.
provider "cloudflare" {}

data "cloudflare_zone" "site" {
  filter = { name = "retro-jb.com" }
}

# Placeholder so the apex is proxied and the redirect rule can see its traffic.
# 100:: is the IPv6 discard prefix; the rule answers before anything reaches it.
resource "cloudflare_dns_record" "apex" {
  zone_id = data.cloudflare_zone.site.id
  name    = "retro-jb.com"
  type    = "AAAA"
  content = "100::"
  proxied = true
  ttl     = 1 # 1 = automatic, required when proxied
  comment = "Placeholder for the apex -> www redirect. Managed by Terraform."
}

resource "cloudflare_ruleset" "redirects" {
  zone_id = data.cloudflare_zone.site.id
  name    = "redirects"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"
  rules = [{
    ref         = "apex_to_www"
    description = "Redirect apex to www"
    expression  = "(http.host eq \"retro-jb.com\")"
    action      = "redirect"
    action_parameters = {
      from_value = {
        status_code           = 301
        preserve_query_string = true
        target_url = {
          expression = "concat(\"https://www.retro-jb.com\", http.request.uri.path)"
        }
      }
    }
  }]
}
```

Notes for an existing zone:
- A zone has one entry-point ruleset per phase. If a redirect rule was ever created in the dashboard for `retro-jb.com`, import that ruleset (`terraform import`) instead of creating a new one, or the apply fails.
- Terraform only manages the records it declares; other records in the zone are left alone. Don't import the whole zone into Terraform unless you mean to manage all of it there.
- API token, least privilege, scoped to `retro-jb.com` only: Zone → DNS → Edit, Zone → Zone → Read, and edit permission for Single Redirects (older docs call it "Dynamic URL Redirects"; confirm the exact name in the token editor, not verified here).
- State: local is fine for one person but is lost with the laptop. An R2 bucket works as an S3-compatible backend. Keep state out of git.

## Open questions

- Keep `workers.dev` enabled after the move (`workersDev: false` turns it off)? Leaving it on means a second origin with separate progress.
- Should the app get an **Import JSON** so users can carry progress from `workers.dev` to `gta6.retro-jb.com`?
- Is `retro-jb.com` in the same Cloudflare account as the `gta6-tracker` Worker?

## Sources

- Workers Custom Domains: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- `cloudflare.config.ts` reference (`domains`, `triggers.fetch`): https://developers.cloudflare.com/cf/projects/cloudflare-config/
- Redirect root to www: https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-root-to-www/
- Single Redirects need proxied traffic: https://developers.cloudflare.com/rules/url-forwarding/single-redirects/create-dashboard/
- Proxy status: https://developers.cloudflare.com/dns/proxy-status/
- Terraform provider v5.30.0 docs: `docs/resources/{dns_record,ruleset,workers_custom_domain}.md` and `docs/data-sources/zone.md` in https://github.com/cloudflare/terraform-provider-cloudflare
- `cf cli search "create a DNS record"` → `cf dns records create`; `cf cli search "create a redirect rule"` → `cf rulesets rules create` (cf 1.0.0, run locally)
- `dig` lookups for `retro-jb.com`, `www.retro-jb.com`, `gta6.retro-jb.com` (NS, A, AAAA, CNAME, MX, TXT), 2026-12-08
