import { memo, useMemo } from "react";
import { CircleMarker } from "react-leaflet";
import type { ILocation } from "../data";
import { useAllLocations } from "../data/useLocations";
import { useTracker } from "../store/tracker";
import { useFoundView } from "../store/view";
import { gameToLatLng } from "./config";
import { markerStyle, type MarkerLook } from "./markerStyles";

interface ILocationDotProps {
  readonly location: ILocation;
  readonly look: MarkerLook;
  readonly onSelect: (id: string) => void;
}

const LocationDot = memo(({ location, look, onSelect }: ILocationDotProps) => {
  const handlers = useMemo(() => ({ click: () => onSelect(location.id) }), [location.id, onSelect]);
  return (
    <CircleMarker
      center={gameToLatLng(location.x, location.y)}
      radius={location.custom ? 7 : 6}
      pathOptions={markerStyle(location.kind, look, !!location.custom)}
      eventHandlers={handlers}
    />
  );
});

export const LocationMarkers = ({ onSelect }: { readonly onSelect: (id: string) => void }) => {
  const { visibleKinds, hideFound } = useTracker();
  const { mode, layers, isFound, statusOf } = useFoundView();
  const all = useAllLocations();
  const shownKinds = useMemo(() => new Set(visibleKinds), [visibleKinds]);

  return all.map((l) => {
    if (!shownKinds.has(l.kind)) return null;
    let look: MarkerLook;
    if (mode === "compare") {
      const status = statusOf(l.id);
      if (!layers[status]) return null;
      look = `compare-${status}`;
    } else {
      const found = isFound(l.id);
      if (hideFound && found) return null;
      look = found ? "found" : "open";
    }
    return <LocationDot key={l.id} location={l} look={look} onSelect={onSelect} />;
  });
};
