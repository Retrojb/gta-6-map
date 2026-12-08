import { Button, Paragraph, SubHeading, Tag } from "@retrojb/ui";
import { Popup } from "react-leaflet";
import { CATEGORY_BY_KEY, type ILocation } from "../data";
import { tracker, useTracker } from "../store/tracker";
import { gameToLatLng } from "./config";

interface ILocationPopupProps {
  readonly location: ILocation;
  readonly onClose: () => void;
}

export const LocationPopup = ({ location, onClose }: ILocationPopupProps) => {
  const { found } = useTracker();
  const category = CATEGORY_BY_KEY.get(location.kind);
  const isFound = Boolean(found[location.id]);
  const trackable = category?.trackable ?? true;

  return (
    <Popup
      position={gameToLatLng(location.x, location.y)}
      eventHandlers={{ remove: onClose }}
      autoPanPadding={[24, 24]}
      maxWidth={320}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1">
          <Tag text={`${category?.icon ?? ""} ${category?.name ?? location.kind}`} size="sm" />
          {location.custom && <Tag text="Your marker" size="sm" tone="info" />}
          {isFound && <Tag text="Found" size="sm" tone="success" />}
        </div>
        <SubHeading level={2} size="heading-sm" className="m-0">
          {location.name}
        </SubHeading>
        {(location.type || location.area) && (
          <Paragraph size="sm" tone="muted" className="m-0">
            {[location.type, location.area].filter(Boolean).join(" · ")}
          </Paragraph>
        )}
        {location.description && <Paragraph className="m-0">{location.description}</Paragraph>}
        <Paragraph size="sm" tone="muted" className="m-0">
          x {Math.round(location.x)}, y {Math.round(location.y)}
        </Paragraph>
        <div className="flex flex-wrap gap-2">
          {trackable && (
            <Button
              size="sm"
              intent={isFound ? "secondary" : "primary"}
              text={isFound ? "Mark as not found" : "Mark as found"}
              onClick={() => tracker.setFound(location.id, !isFound)}
            />
          )}
          {location.custom && (
            <Button
              size="sm"
              intent="danger"
              text="Delete marker"
              onClick={() => {
                if (confirm(`Delete "${location.name}"?`)) {
                  tracker.removeCustom(location.id);
                  onClose();
                }
              }}
            />
          )}
        </div>
      </div>
    </Popup>
  );
};
