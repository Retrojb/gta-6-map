import { Button, CheckboxGroup, Paragraph, ProgressBar, SectionHeading, Toggle } from "@retrojb/ui";
import { useMemo } from "react";
import { CATEGORIES, GROUPS } from "../data";
import { useKindCounts } from "../data/useLocations";
import { tracker, useTracker } from "../store/tracker";
import { useFoundView } from "../store/view";
import { FriendsPanel } from "./FriendsPanel";

const PROGRESS_LABEL = {
  mine: "Found in shown categories",
  group: "Found by the group in shown categories",
  compare: "Found by you in shown categories",
} as const;

interface ISidePanelProps {
  readonly adding: boolean;
  readonly onToggleAdding: () => void;
}

export const SidePanel = ({ adding, onToggleAdding }: ISidePanelProps) => {
  const { visibleKinds, hideFound, custom, found } = useTracker();
  const counts = useKindCounts();
  const { mode } = useFoundView();

  const progress = useMemo(() => {
    let total = 0;
    let found = 0;
    for (const c of CATEGORIES) {
      if (!c.trackable || !visibleKinds.includes(c.key)) continue;
      const n = counts.get(c.key);
      total += n?.total ?? 0;
      found += n?.found ?? 0;
    }
    return { total, found };
  }, [counts, visibleKinds]);

  const groups = useMemo(
    () => GROUPS.map((group) => ({ group, kinds: CATEGORIES.filter((c) => c.group === group) })),
    [],
  );

  return (
    <aside
      aria-label="Map filters and progress"
      className="flex flex-col gap-5 overflow-y-auto border-border bg-surface p-4 max-md:max-h-[45vh] max-md:border-b md:w-80 md:shrink-0 md:border-r"
    >
      <section className="flex flex-col gap-3">
        <SectionHeading size="heading-sm">Progress</SectionHeading>
        <ProgressBar
          label={PROGRESS_LABEL[mode]}
          value={progress.found}
          max={Math.max(progress.total, 1)}
          valueText={`${progress.found} of ${progress.total}`}
          formatValue={() => `${progress.found} / ${progress.total}`}
          showValue
        />
        {mode !== "compare" && (
          <Toggle label="Hide found" checked={hideFound} onCheckedChange={(v) => tracker.setHideFound(v)} />
        )}
      </section>

      <FriendsPanel />

      <section className="flex flex-col gap-2">
        <SectionHeading size="heading-sm">Your markers</SectionHeading>
        <Paragraph size="sm" tone="muted" className="m-0">
          {adding
            ? "Click the map where you found it."
            : `${custom.length} saved in this browser. Add one for anything the map is missing.`}
        </Paragraph>
        <Button
          intent={adding ? "secondary" : "primary"}
          size="sm"
          text={adding ? "Cancel adding" : "Add a marker"}
          aria-pressed={adding}
          onClick={onToggleAdding}
        />
      </section>

      <section className="flex flex-col gap-2">
        <SectionHeading size="heading-sm">Backup</SectionHeading>
        <Paragraph size="sm" tone="muted" className="m-0">
          {`Downloads your ${Object.keys(found).length} found and ${custom.length} custom markers as a JSON file. Clearing site data erases what isn't backed up.`}
        </Paragraph>
        <Button intent="secondary" size="sm" text="Export JSON" onClick={tracker.exportJson} />
      </section>

      {groups.map(({ group, kinds }) => (
        <CheckboxGroup
          key={group}
          label={group}
          selectAllLabel={`All ${group.toLowerCase()}`}
          value={visibleKinds.filter((k) => kinds.some((c) => c.key === k))}
          onValueChange={(selected) =>
            tracker.setVisibleKinds([...visibleKinds.filter((k) => !kinds.some((c) => c.key === k)), ...selected])
          }
          options={kinds.map((c) => {
            const n = counts.get(c.key);
            return {
              value: c.key,
              label: (
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block size-3 shrink-0 rounded-full border border-neutral-9"
                    style={{ background: c.colour }}
                  />
                  <span>
                    {c.icon} {c.name}
                  </span>
                  <span className="ml-auto text-foreground-muted tabular-nums">
                    {c.trackable ? `${n?.found ?? 0}/${n?.total ?? 0}` : (n?.total ?? 0)}
                  </span>
                </span>
              ),
            };
          })}
        />
      ))}
    </aside>
  );
};
