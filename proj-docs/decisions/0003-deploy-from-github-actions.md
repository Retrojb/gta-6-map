# 0003 Deploy from GitHub Actions

- Status: accepted
- Date: 2026-12-09

## Context
Deploys were `npm run deploy` from a laptop, signed in with `cf auth login`. Nothing made sure lint and tests passed first, and there was no record of what was deployed when. The repo is on GitHub (`Retrojb/gta-6-map`).

## Options
1. **GitHub Actions with `cf` and an API token**, following Cloudflare's [Use cf in CI](https://developers.cloudflare.com/cf/ci/) guide. Build once, dry-run on pull requests, deploy the same build from `main`.
2. **Workers Builds** (Cloudflare connects to the GitHub repo and builds on push). No token to manage, but the build runs on Cloudflare's side, so `npm run tiles` (GTADB download) and the tests would have to run there too, and the setup lives in the dashboard instead of the repo.
3. **Keep deploying by hand.** Nothing to set up, nothing enforced.

## Decision
Option 1. The workflow file is versioned with the code, runs the same lint, test and build commands as local development, and the token can be limited to the one account and zone.

Details:
- Two jobs. `build` has no secrets and runs on pull requests too. `deploy` runs only on `main` (push or manual run) in a `production` GitHub environment that holds the secrets.
- `deploy` uses `cf deploy --prebuilt` on the artifact from `build`, so what was tested is what ships.
- Deploys on every push to `main`. To require a manual approval instead, add a required reviewer to the `production` environment; the workflow doesn't need to change.
- Map tiles are cached with `actions/cache`, keyed on `scripts/build-tiles.mjs`, so the GTADB API is hit only when the script changes or the cache expires (7 days unused).
- Actions are pinned to major versions (`@v7` etc.). Pinning to commit SHAs is stricter; worth doing if the repo gets collaborators.

## Consequences
- One Cloudflare API token to create, store as an environment secret and rotate. Setup: [GitHub Actions deploy](../process/github-deploy.md).
- Pushing to `main` changes production. Work on branches and merge through pull requests.
- `npm run deploy` from a laptop still works and bypasses the checks; use it only for the first deploy or emergencies.
