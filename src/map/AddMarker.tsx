import { Button, ComboBox, Input, SubHeading } from "@retrojb/ui";
import type { LatLng } from "leaflet";
import { useState, type FormEvent } from "react";
import { Popup, useMapEvents } from "react-leaflet";
import { CATEGORIES, CATEGORY_BY_KEY, type ICategory } from "../data";
import { tracker } from "../store/tracker";
import { WORLD_BOUNDS } from "./config";

interface IAddMarkerProps {
  readonly active: boolean;
  readonly onDone: (createdId: string | null) => void;
}

/** While active, a click on the map opens a form to save a marker there. */
export const AddMarker = ({ active, onDone }: IAddMarkerProps) => {
  const [draft, setDraft] = useState<LatLng | null>(null);

  useMapEvents({
    click(e) {
      // Outside the tiled world there is nothing to find.
      if (active && WORLD_BOUNDS.contains(e.latlng)) setDraft(e.latlng);
    },
  });

  if (!active || !draft) return null;

  return (
    <Popup
      position={draft}
      eventHandlers={{ remove: () => setDraft(null) }}
      maxWidth={320}
      minWidth={260}
      autoPanPadding={[24, 24]}
    >
      <AddMarkerForm
        // Gameplay y is the Leaflet latitude.
        x={draft.lng}
        y={draft.lat}
        onCancel={() => {
          setDraft(null);
          onDone(null);
        }}
        onSaved={(id) => {
          setDraft(null);
          onDone(id);
        }}
      />
    </Popup>
  );
};

const TRACKABLE = CATEGORIES.filter((c) => c.trackable);
const DEFAULT_KIND = "other";
const categoryLabel = (c: ICategory) => `${c.icon} ${c.name}`;

interface IAddMarkerFormProps {
  readonly x: number;
  readonly y: number;
  readonly onCancel: () => void;
  readonly onSaved: (id: string) => void;
}

const AddMarkerForm = ({ x, y, onCancel, onSaved }: IAddMarkerFormProps) => {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string | null>(DEFAULT_KIND);
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const nameError = submitted && !name.trim() ? "Give the marker a name." : undefined;
  const kindError = submitted && !(kind && CATEGORY_BY_KEY.has(kind)) ? "Pick a category." : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const trimmed = name.trim();
    if (!trimmed || !kind || !CATEGORY_BY_KEY.has(kind)) return;
    const created = tracker.addCustom({
      kind,
      name: trimmed.slice(0, 120),
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      ...(description.trim() ? { description: description.trim().slice(0, 1000) } : {}),
    });
    onSaved(created.id);
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={submit}
      noValidate
      onKeyDown={(e) => {
        // Enter in the category box picks an option; it shouldn't also submit.
        if (e.key === "Enter" && (e.target as HTMLElement).getAttribute("role") === "combobox") e.preventDefault();
      }}
    >
      <SubHeading level={2} size="heading-sm" className="m-0">
        New marker
      </SubHeading>
      <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} error={nameError} autoFocus />
      <ComboBox<ICategory>
        label="Category"
        options={TRACKABLE}
        getOptionLabel={categoryLabel}
        getOptionValue={(c) => c.key}
        value={kind}
        defaultInputValue={categoryLabel(CATEGORY_BY_KEY.get(DEFAULT_KIND)!)}
        onValueChange={(value) => setKind(value)}
        error={kindError}
        openOnFocus
      />
      <Input label="Notes" description="Optional" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" intent="primary" text="Save marker" />
        <Button type="button" size="sm" intent="secondary" text="Cancel" onClick={onCancel} />
      </div>
    </form>
  );
};
