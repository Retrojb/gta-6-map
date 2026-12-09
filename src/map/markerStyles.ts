import type { PathOptions } from "leaflet";
import { CATEGORY_BY_KEY } from "../data";
import type { CompareStatus } from "../store/group";

/**
 * How a marker is drawn:
 * - open / found: the normal views. Open markers use the category colour.
 * - compare statuses: colour shows who found it, so it reads across categories.
 */
export type MarkerLook = "open" | "found" | `compare-${CompareStatus}`;

/** Compare colours, also used for the legend in the side panel. */
export const COMPARE_COLOURS: Readonly<Record<CompareStatus, string>> = {
  both: "#9ca3af",
  mine: "#2563eb",
  theirs: "#f59e0b",
  none: "", // category colour, dimmed
};

const FOUND: PathOptions = { color: "#1f2937", weight: 1, fillColor: "#9ca3af", fillOpacity: 0.55, opacity: 0.6 };

// Cached so react-leaflet only restyles a marker when its look changes.
const cache = new Map<string, PathOptions>();

export const markerStyle = (kind: string, look: MarkerLook, custom: boolean): PathOptions => {
  const key = `${kind}:${look}:${custom}`;
  let style = cache.get(key);
  if (style) return style;
  const categoryColour = CATEGORY_BY_KEY.get(kind)?.colour ?? "#ffffff";
  const ring = { color: custom ? "#ffffff" : "#111827", weight: custom ? 2.5 : 1 };
  switch (look) {
    case "found":
    case "compare-both":
      style = FOUND;
      break;
    case "open":
      style = { ...ring, fillColor: categoryColour, fillOpacity: 0.95 };
      break;
    case "compare-mine":
    case "compare-theirs":
      style = { ...ring, weight: ring.weight + 1, fillColor: COMPARE_COLOURS[look.slice(8) as CompareStatus], fillOpacity: 0.95 };
      break;
    case "compare-none":
      style = { ...ring, fillColor: categoryColour, fillOpacity: 0.35, opacity: 0.5 };
      break;
  }
  cache.set(key, style);
  return style;
};
