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

`npm run tiles` downloads 16 images from the GTADB static map API, stitches them, and cuts a zoom 0–5 tile pyramid into `public/tiles` (gitignored). The GTADB tile server blocks hotlinking, so tiles are served locally.

## Map coordinates

The map uses a custom Leaflet CRS (`src/map/config.ts`) where a position is `[y, x]` in GTA VI in-game metres, the same system GTADB uses. Use `gameToLatLng(x, y)` to place markers.

## Attribution

Base map: GTA VI in-game map via [GTADB.ORG](https://gtadb.org) (CC BY 4.0). Map artwork © Rockstar Games.
Locations: [Open GTA 6 Map](https://github.com/fbritoferreira/gta6) by fbritoferreira (CC BY 4.0); coordinates converted and unused fields dropped. Keep both credits in the map's corner if you publish the site.

## Styling note

`@retrojb/ui`'s stylesheet is unlayered, so its utilities beat this app's Tailwind utilities when both set the same property on one element. Write app layout classes that add to the library's rather than override them (`flex max-md:flex-col`, not `flex-col md:flex-row`).
