# GitHub Actions deploy

The workflow is `.github/workflows/deploy.yml`. Decision: [0003](../decisions/0003-deploy-from-github-actions.md).

## What it does

| Event | Jobs |
|-------|------|
| Pull request | `build`: lint, Worker tests, map tiles (cached), `npm run build`, `cf deploy --prebuilt --dry-run`. No secrets. |
| Push to `main` | `build`, then `deploy`: `cf deploy --prebuilt` of the exact build output, then a `curl` check of `https://gta6.retro-jb.com/`. |
| **Run workflow** (Actions tab → CI and deploy → Run workflow, branch `main`) | Same as a push to `main`. Use it to redeploy without a new commit. Picking another branch runs only `build`. |

Only one deploy runs at a time. A second one waits for the first to finish.

## One-time setup

### 1. Create the Cloudflare API token
Dashboard → My Profile → API Tokens → Create Token → Custom token:

| Scope | Permission | Why |
|-------|------------|-----|
| Account → `<your account>` | Workers → **Editor** | Deploy new versions of `gta6-tracker`. Per-Worker scoping doesn't work here because Custom Domains don't support per-Worker roles yet. |
| Zone → `retro-jb.com` only | Workers Routes → **Edit** (Write) | Create and update the `gta6.retro-jb.com` Custom Domain. |

- If `gta6-tracker` has never been deployed to this account, the first deploy creates it, which needs Workers **Admin** instead of Editor. Either do that first deploy from your machine (`npx cf auth login`, `npm run deploy`) or grant Admin and drop it back to Editor afterwards.
- Set an expiry date and a reminder to rotate it.
- Leave out everything else (DNS, other zones, R2, D1). The Custom Domain's DNS record is created by Cloudflare as part of the Workers Routes permission.

Source: [Workers roles and permissions](https://developers.cloudflare.com/workers/authorization/workers/).

### 2. Create the GitHub environment and secrets
GitHub repo `Retrojb/gta-6-map` → Settings → Environments → New environment → `production`.

- Deployment branches and tags: **Selected branches**, add `main`. This stops other branches from reading the secrets.
- Optional: **Required reviewers** (yourself) if you want to approve each deploy by hand.
- Environment secrets:
  - `CLOUDFLARE_API_TOKEN`: the token from step 1.
  - `CLOUDFLARE_ACCOUNT_ID`: the account ID from the dashboard (Workers & Pages overview, right-hand side, or the URL `dash.cloudflare.com/<account-id>`).

Put them on the environment, not as repository secrets, so only the `deploy` job can read them.

### 3. First run
Push to `main` (or Run workflow). Then check:
- The `deploy` job log shows the upload and the `gta6.retro-jb.com` domain.
- `curl -sI https://gta6.retro-jb.com` returns `200`.
- Dashboard → `retro-jb.com` → DNS shows a `Worker` record for `gta6`.

The first deploy with a new Custom Domain can take a few minutes for the certificate. The smoke test retries for about a minute; if it still fails, rerun the job once the certificate is issued.

## Troubleshooting

- **`More than one account available`**: `CLOUDFLARE_ACCOUNT_ID` is missing or empty in the `production` environment.
- **Authentication / permission error on the domain step**: the token lacks Workers Routes Edit on `retro-jb.com`, or `retro-jb.com` is in a different account than the one in `CLOUDFLARE_ACCOUNT_ID`.
- **Hostname already has a record**: a `gta6` record exists in the zone (made by hand). Delete it in the dashboard and rerun.
- **Tiles step fails**: the GTADB static map API is down or rate-limiting. Rerun later; once one run succeeds the tiles are cached until `scripts/build-tiles.mjs` changes.

## Local equivalent
`npm run deploy` still works from your machine with `npx cf auth login`. Prefer the workflow so every deploy has passed lint and tests.
