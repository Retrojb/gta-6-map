# GTA VI Tracker

A React + Vite app for tracking progress in GTA VI on an interactive map of Leonida and Vice City. UI components come from [`@retrojb/ui`](https://www.npmjs.com/package/@retrojb/ui), the map uses Leaflet via `react-leaflet`.

## Setup

```sh
npm install
npm run tiles   # one-time: builds public/tiles (~22 MB, 1365 tiles, ~25 s)
npm run dev
```

`npm run data` refreshes `src/data/` from [Open GTA 6 Map](https://github.com/fbritoferreira/gta6) (5,838 locations in 48 categories, CC BY 4.0), converting its coordinates to game metres. The snapshot is committed, so rerun it to pick up locations the community has added since.

## Progress

Found locations, your own markers and the category filters are saved in `localStorage` under `gta6-tracker:v1` (`src/store/tracker.ts`). That is per browser: clearing site data deletes it. **Export JSON** in the side panel downloads a backup (`gta6-tracker-YYYY-MM-DD.json`): the stored state plus an `exportedAt` time.

## Friends (shared and compare progress)

The **Friends** section of the side panel puts you in a group with up to 11 friends. **Start a group** gives you a 12-character code and an invite link (`/?join=CODE`); friends open the link, enter a name and join. Each member's found locations and custom markers are uploaded about 1.5 s after a change, and everyone's progress is downloaded every 30 s while the tab is visible, when you return to the tab, and on **Sync now**.

**Show on the map** has three views:

- **Mine**: only your finds count, as before.
- **Group**: a location counts as found once anyone ticked under Members has found it, and their custom markers show (read-only).
- **Compare**: markers are coloured by who found them (grey: you and a friend, blue: only you, amber: only friends, faded category colour: nobody). Each of the four is a layer you can hide; untick friends to compare with just one.

Your own progress still lives in `localStorage` and is the source of truth; the server holds a copy per member. Anyone with the code can join, so treat it like a password. Leaving deletes your copy from the server, and the last member out deletes the group.

### Backend

`worker/` is a Cloudflare Worker with one SQLite-backed Durable Object per group (`GroupRoom`), configured in `cloudflare.config.ts`. The API contract and input validation are in `shared/group.ts`, used by both the Worker and the app. Each member gets a random bearer token on joining; the server stores only its SHA-256. Uploads are capped at 20,000 found entries, 1,000 custom markers and 1.5 MB. Rate limits: 10 creates/joins per minute per IP, 120 sync requests per minute per group (both per Cloudflare location).

```sh
npm run dev       # app and Worker together (Cloudflare Vite plugin, local Durable Objects)
npm test          # Worker tests in workerd (@cloudflare/vitest-plugin)
npx cf auth login # once
npm run deploy    # build, then cf deploy to https://gta6.retro-jb.com (and <name>.<subdomain>.workers.dev)
```

Production deploys normally run from GitHub Actions (`.github/workflows/deploy.yml`): pull requests get lint, tests, a build and a dry-run deploy; pushes to `main` and manual **Run workflow** runs deploy. Setup and token permissions are in `proj-docs/process/github-deploy.md`. The `gta6.retro-jb.com` Custom Domain is declared in `cloudflare.config.ts`; `cf deploy` creates its DNS record and certificate.

The rate-limit `namespace` ids (`6001`, `6002`) must be unique in your Cloudflare account; change them in `cloudflare.config.ts` if they clash. The build output goes to `.cloudflare/output` (gitignored) and includes `public/tiles`, so run `npm run tiles` before deploying.

`npm run tiles` downloads 16 images from the GTADB static map API, stitches them, and cuts a zoom 0–5 tile pyramid into `public/tiles` (gitignored). The GTADB tile server blocks hotlinking, so tiles are served locally.

## Map coordinates

The map uses a custom Leaflet CRS (`src/map/config.ts`) where a position is `[y, x]` in GTA VI in-game metres, the same system GTADB uses. Use `gameToLatLng(x, y)` to place markers.

## Attribution

Base map: GTA VI in-game map via [GTADB.ORG](https://gtadb.org) (CC BY 4.0). Map artwork © Rockstar Games.
Locations: [Open GTA 6 Map](https://github.com/fbritoferreira/gta6) by fbritoferreira (CC BY 4.0); coordinates converted and unused fields dropped. Keep both credits in the map's corner if you publish the site.

## Styling note

`@retrojb/ui`'s stylesheet is unlayered, so its utilities beat this app's Tailwind utilities when both set the same property on one element. Write app layout classes that add to the library's rather than override them (`flex max-md:flex-col`, not `flex-col md:flex-row`).
