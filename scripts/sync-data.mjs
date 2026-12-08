// Downloads the location dataset from Open GTA 6 Map and writes a trimmed copy
// to src/data/, converted to GTA VI game coordinates (metres, the system our
// map and GTADB use).
//
// Source: Open GTA 6 Map by fbritoferreira, https://github.com/fbritoferreira/gta6
// License: CC BY 4.0. Changes: coordinates converted, unused fields dropped.
//
// Rerun to pull in locations the community has added since.

import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://fbritoferreira.github.io/gta6";
const OUT = new URL("../src/data/", import.meta.url);

const getJson = async (path) => {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
};

const [categories, locations] = await Promise.all([
  getJson("/data/categories.json"),
  getJson("/data/locations.json"),
]);

// Map units -> game metres (from the dataset's README, verified against GTADB).
const toGame = (v) => Math.round(v * 32 - 16384);

const kinds = new Set(categories.kinds.map((k) => k.key));
const out = [];
for (const l of locations) {
  if (!kinds.has(l.kind) || typeof l.x !== "number" || typeof l.y !== "number") {
    console.warn(`skipping ${l.id}: unknown kind or missing coordinates`);
    continue;
  }
  const entry = { id: l.id, kind: l.kind, x: toGame(l.x), y: -toGame(l.y), name: l.name };
  if (l.type) entry.type = l.type;
  if (l.description) entry.description = l.description;
  if (l.area) entry.area = l.area;
  out.push(entry);
}

await mkdir(OUT, { recursive: true });
await writeFile(
  new URL("categories.json", OUT),
  JSON.stringify(
    {
      groups: categories.groups,
      kinds: categories.kinds.map(({ key, name, colour, icon, group, pinnable }) => ({
        key,
        name,
        colour,
        icon,
        group,
        trackable: pinnable,
      })),
    },
    null,
    2,
  ) + "\n",
);
await writeFile(new URL("locations.json", OUT), JSON.stringify(out) + "\n");
console.log(`wrote ${categories.kinds.length} categories and ${out.length} locations to src/data/`);
