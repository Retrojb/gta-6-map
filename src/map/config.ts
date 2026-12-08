import L from "leaflet";

/**
 * The tiled area of the world, in GTA VI in-game metres (the same coordinate
 * system GTADB uses). Must match scripts/build-tiles.mjs.
 */
export const WORLD = { minX: -12288, maxX: 8192, minY: -10240, maxY: 10240 } as const;

const WORLD_SIZE = WORLD.maxX - WORLD.minX; // 20480 m
const PX_PER_METRE_Z0 = 256 / WORLD_SIZE; // one 256px tile covers the world at zoom 0

export const MIN_ZOOM = 0;
export const MAX_NATIVE_ZOOM = 5;
export const MAX_ZOOM = 7;

/**
 * A flat CRS where LatLng is [y, x] in game metres, so a marker at game
 * position (x, y) is simply `[y, x]`. y grows northward, like the game.
 */
export const GAME_CRS: L.CRS = L.extend({}, L.CRS.Simple, {
  transformation: new L.Transformation(
    PX_PER_METRE_Z0,
    -WORLD.minX * PX_PER_METRE_Z0,
    -PX_PER_METRE_Z0,
    WORLD.maxY * PX_PER_METRE_Z0,
  ),
});

export const WORLD_BOUNDS = L.latLngBounds([WORLD.minY, WORLD.minX], [WORLD.maxY, WORLD.maxX]);

/** Downtown Vice City. */
export const VICE_CITY_CENTER: L.LatLngTuple = [1200, -700];
export const INITIAL_ZOOM = 2;

/** Converts game coordinates to a Leaflet position. */
export const gameToLatLng = (x: number, y: number): L.LatLngTuple => [y, x];

export const TILE_URL = `${import.meta.env.BASE_URL}tiles/{z}/{y}/{x}.jpg`;

export const MAP_ATTRIBUTION =
  'Base map: GTA VI in-game map via <a href="https://gtadb.org" target="_blank" rel="noreferrer">GTADB.ORG</a> (CC BY 4.0). Map artwork © Rockstar Games';
