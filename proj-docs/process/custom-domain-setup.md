# Custom domain setup

Runbook for putting the app on `gta6.retro-jb.com`. Background: [research note](../research/2026-12-08-custom-domain-dns.md), decisions [0001](../decisions/0001-subdomain-workers-custom-domain.md) and [0002](../decisions/0002-no-terraform-for-now.md).

## 1. Check the zone and account
1. `dig +short NS retro-jb.com` lists `randall.ns.cloudflare.com` and `fay.ns.cloudflare.com` (true on 2026-12-08).
2. In the dashboard, confirm `retro-jb.com` is in the same account `cf` deploys to (`npx cf auth whoami`).
3. In the `retro-jb.com` DNS page, confirm there is no existing record named `gta6`. A CNAME there blocks the custom domain; any other record would conflict.

## 2. Attach the hostname to the Worker
1. `cloudflare.config.ts` has `domains: ["gta6.retro-jb.com"]` in the `worker` block (added 2026-12-09).
2. Deploy: push to `main` or use **Run workflow** (see [GitHub Actions deploy](github-deploy.md)). From a laptop: `npm run tiles` if `public/tiles` is missing, then `npm run deploy`.
3. Check: `curl -sI https://gta6.retro-jb.com` returns `200`, and the `retro-jb.com` DNS page shows a record of type `Worker` for `gta6`. The certificate can take a few minutes on the first deploy.
4. Check the API reaches the Worker: `curl -si https://gta6.retro-jb.com/api/groups/AAAAAAAAAAAA` should return a JSON error from the Worker (no token, unknown group), not the app's HTML.

## 3. Before sharing the URL
- Decide on `workersDev` (open question in the research note). If turning it off, add `workersDev: false` and redeploy.
- Tell existing users to **Export JSON** on the `workers.dev` URL; their progress doesn't move on its own.
- Update the root `README.md` deploy section with the new URL.

## Undo
Remove the `domains` line and run `npm run deploy`, then check Workers & Pages → `gta6-tracker` → Settings → Domains & Routes. If `gta6.retro-jb.com` is still listed, remove it there; that also deletes its DNS record. (Not yet verified whether `cf deploy` detaches domains dropped from the config.) `workers.dev` keeps working if it's still enabled.
