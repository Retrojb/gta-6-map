import type { PathOptions } from "leaflet";
import { memo, useMemo } from "react";
import { CircleMarker } from "react-leaflet";
import { CATEGORY_BY_KEY, type ILocation } from "../data";
import { useAllLocations } from "../data/useLocations";
import { useTracker } from "../store/tracker";
import { gameToLatLng } from "./config";

// Cached per kind so react-leaflet only restyles a marker when its state changes.
const styleCache = new Map<string, PathOptions>();
const markerStyle = (kind: string, found: boolean, custom: boolean): PathOptions => {
  const cacheKey = `${kind}:${found}:${custom}`;
  let style = styleCache.get(cacheKey);
  if (!style) {
    style = found
      ? { color: "#1f2937", weight: 1, fillColor: "#9ca3af", fillOpacity: 0.55, opacity: 0.6 }
      : {
          color: custom ? "#ffffff" : "#111827",
          weight: custom ? 2.5 : 1,
          fillColor: CATEGORY_BY_KEY.get(kind)?.colour ?? "#ffffff",
          fillOpacity: 0.95,
        };
    styleCache.set(cacheKey, style);
  }
  return style;
};

interface ILocationDotProps {
  readonly location: ILocation;
  readonly found: boolean;
  readonly onSelect: (id: string) => void;
}

const LocationDot = memo(({ location, found, onSelect }: ILocationDotProps) => {
  const handlers = useMemo(() => ({ click: () => onSelect(location.id) }), [location.id, onSelect]);
  return (
    <CircleMarker
      center={gameToLatLng(location.x, location.y)}
      radius={location.custom ? 7 : 6}
      pathOptions={markerStyle(location.kind, found, !!location.custom)}
      eventHandlers={handlers}
    />
  );
});

export const LocationMarkers = ({ onSelect }: { readonly onSelect: (id: string) => void }) => {
  const { visibleKinds, found, hideFound } = useTracker();
  const all = useAllLocations();
  const shownKinds = useMemo(() => new Set(visibleKinds), [visibleKinds]);

  return all.map((l) => {
    const isFound = Boolean(found[l.id]);
    if (!shownKinds.has(l.kind) || (hideFound && isFound)) return null;
    return <LocationDot key={l.id} location={l} found={isFound} onSelect={onSelect} />;
  });
};
