// Builds the map tile pyramid in public/tiles from the GTADB static map API.
//
// The GTADB tile server rejects hotlinked requests, but the static map API
// returns up to 2048x2048 px per call. This script fetches a 4x4 grid of those,
// stitches them into one 8192x8192 image and cuts a {z}/{y}/{x}.jpg pyramid
// (zoom 0-5) that Leaflet serves locally.
//
// Base map: GTA VI in-game map via GTADB.ORG (CC BY 4.0). Map artwork © Rockstar Games.
//
// The world extent and scale must match src/map/config.ts.

import { mkdir, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";

const WORLD = { minX: -12288, maxY: 10240, size: 20480 }; // metres, square
const IMAGE_PX = 8192;
const GRID = 4;
const CHUNK_PX = IMAGE_PX / GRID; // 2048, the API maximum
const SCALE = IMAGE_PX / WORLD.size; // px per metre (0.4)
const CHUNK_M = CHUNK_PX / SCALE;
const OUT = new URL("../public/tiles/", import.meta.url);

// The API rejects centres outside roughly this box ("Coordinates out of bounds"),
// though it renders ocean past it. Chunks whose centre falls outside are
// requested at the nearest allowed centre and shifted into place; the uncovered
// strip is open ocean and gets the background colour.
const CENTRE_BOUNDS = { minX: -11000, maxX: 4000, minY: -9000, maxY: 11000 };
// Shift steps of 2.5 m keep the pixel offset whole at 0.4 px/m.
const clampCentre = (v, min, max) => Math.round(Math.min(max, Math.max(min, v)) / 2.5) * 2.5;

const fetchChunk = async (col, row) => {
  const wantX = WORLD.minX + (col + 0.5) * CHUNK_M;
  const wantY = WORLD.maxY - (row + 0.5) * CHUNK_M;
  const cx = clampCentre(wantX, CENTRE_BOUNDS.minX, CENTRE_BOUNDS.maxX);
  const cy = clampCentre(wantY, CENTRE_BOUNDS.minY, CENTRE_BOUNDS.maxY);
  const url = new URL("https://api.gtadb.org/staticmap");
  url.search = new URLSearchParams({
    gta: "6",
    x: String(cx),
    y: String(cy),
    w: String(CHUNK_PX),
    h: String(CHUNK_PX),
    scale: String(SCALE),
  }).toString();

  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url);
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("image/")) {
      const input = Buffer.from(await res.arrayBuffer());
      // Where the returned image sits relative to the slot it should fill.
      const dx = Math.round((cx - wantX) * SCALE);
      const dy = Math.round((wantY - cy) * SCALE);
      if (dx === 0 && dy === 0) return { input, left: col * CHUNK_PX, top: row * CHUNK_PX };
      const left = Math.max(0, -dx);
      const top = Math.max(0, -dy);
      const width = CHUNK_PX - Math.abs(dx);
      const height = CHUNK_PX - Math.abs(dy);
      const cropped = await sharp(input).extract({ left, top, width, height }).toBuffer();
      return {
        input: cropped,
        left: col * CHUNK_PX + Math.max(0, dx),
        top: row * CHUNK_PX + Math.max(0, dy),
      };
    }
    console.warn(`chunk ${col},${row}: HTTP ${res.status} (${type}), attempt ${attempt}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  throw new Error(`Failed to fetch chunk ${col},${row}`);
};

const composites = [];
for (let row = 0; row < GRID; row++) {
  for (let col = 0; col < GRID; col++) {
    // Sequential on purpose: the API is a free community service.
    composites.push(await fetchChunk(col, row));
    console.log(`fetched chunk ${row * GRID + col + 1}/${GRID * GRID}`);
  }
}

sharp.cache(false);
const full = await sharp({
  create: { width: IMAGE_PX, height: IMAGE_PX, channels: 3, background: "#2c8fb0" },
  limitInputPixels: false,
})
  .composite(composites)
  .removeAlpha()
  .raw()
  .toBuffer();

await rm(OUT, { recursive: true, force: true });

const maxZoom = Math.log2(IMAGE_PX / 256);
for (let z = maxZoom; z >= 0; z--) {
  const size = 256 * 2 ** z;
  const level = await sharp(full, { raw: { width: IMAGE_PX, height: IMAGE_PX, channels: 3 }, limitInputPixels: false })
    .resize(size, size, { kernel: "lanczos3" })
    .removeAlpha()
    .raw()
    .toBuffer();
  const count = 2 ** z;
  for (let y = 0; y < count; y++) {
    const dir = new URL(`${z}/${y}/`, OUT);
    await mkdir(dir, { recursive: true });
    for (let x = 0; x < count; x++) {
      const tile = await sharp(level, { raw: { width: size, height: size, channels: 3 }, limitInputPixels: false })
        .extract({ left: x * 256, top: y * 256, width: 256, height: 256 })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
      await writeFile(new URL(`${x}.jpg`, dir), tile);
    }
  }
  console.log(`zoom ${z}: ${count * count} tiles`);
}
console.log("done: public/tiles");
