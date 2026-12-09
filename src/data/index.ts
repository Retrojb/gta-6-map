import categoriesJson from "./categories.json";
import locationsJson from "./locations.json";

export interface ICategory {
  readonly key: string;
  readonly name: string;
  readonly colour: string;
  readonly icon: string;
  readonly group: string;
  /** Whether players can mark locations of this kind as found. */
  readonly trackable: boolean;
}

/** A point on the map, in game metres. */
export interface ILocation {
  readonly id: string;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly type?: string;
  readonly description?: string;
  readonly area?: string;
  /** True for markers a player added. */
  readonly custom?: boolean;
  /** For a friend's marker, the friend's name. Absent for yours. */
  readonly owner?: string;
}

export const GROUPS: readonly string[] = categoriesJson.groups;
export const CATEGORIES: readonly ICategory[] = categoriesJson.kinds;
export const CATEGORY_BY_KEY: ReadonlyMap<string, ICategory> = new Map(CATEGORIES.map((c) => [c.key, c]));
export const KNOWN_LOCATIONS: readonly ILocation[] = locationsJson;

export const DEFAULT_VISIBLE_KINDS: readonly string[] = CATEGORIES.filter((c) => c.group === "Collectibles").map(
  (c) => c.key,
);

export const DATA_ATTRIBUTION =
  'Locations: <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noreferrer">Open GTA 6 Map</a> (CC BY 4.0)';
