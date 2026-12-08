import { useCallback, useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import { DATA_ATTRIBUTION } from "../data";
import { useAllLocations } from "../data/useLocations";
import { AddMarker } from "./AddMarker";
import {
  GAME_CRS,
  INITIAL_ZOOM,
  MAP_ATTRIBUTION,
  MAX_NATIVE_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
  TILE_URL,
  VICE_CITY_CENTER,
  WORLD_BOUNDS,
} from "./config";
import { LocationMarkers } from "./LocationMarkers";
import { LocationPopup } from "./LocationPopup";

interface ILeonidaMapProps {
  readonly adding: boolean;
  readonly onAddingDone: () => void;
}

export const LeonidaMap = ({ adding, onAddingDone }: ILeonidaMapProps) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const all = useAllLocations();
  const selected = selectedId ? all.find((l) => l.id === selectedId) : undefined;

  // Marker clicks also reach the map, so while adding they place the new marker
  // (useful right next to an existing one) instead of selecting.
  const addingRef = useRef(adding);
  useEffect(() => {
    addingRef.current = adding;
  }, [adding]);
  const select = useCallback((id: string) => {
    if (!addingRef.current) setSelectedId(id);
  }, []);
  const clear = useCallback(() => setSelectedId(null), []);

  return (
    <MapContainer
      crs={GAME_CRS}
      center={VICE_CITY_CENTER}
      zoom={INITIAL_ZOOM}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      maxBounds={WORLD_BOUNDS.pad(0.1)}
      maxBoundsViscosity={1}
      zoomSnap={0.5}
      preferCanvas
      className={`h-full w-full ${adding ? "cursor-crosshair" : ""}`}
    >
      <TileLayer
        url={TILE_URL}
        bounds={WORLD_BOUNDS}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        maxNativeZoom={MAX_NATIVE_ZOOM}
        noWrap
        attribution={`${MAP_ATTRIBUTION} | ${DATA_ATTRIBUTION}`}
      />
      <LocationMarkers onSelect={select} />
      {selected && !adding && <LocationPopup key={selected.id} location={selected} onClose={clear} />}
      <AddMarker
        active={adding}
        onDone={(id) => {
          onAddingDone();
          if (id) setSelectedId(id);
        }}
      />
    </MapContainer>
  );
};
