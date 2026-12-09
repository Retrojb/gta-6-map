import { useMemo } from "react";
import { CATEGORIES, KNOWN_LOCATIONS, type ILocation } from "./index";
import { useTracker } from "../store/tracker";
import { useFoundView } from "../store/view";

/** The dataset, your own markers and, in the group and compare views, shown friends' markers. */
export const useAllLocations = (): readonly ILocation[] => {
  const { custom } = useTracker();
  const { mode, friends } = useFoundView();
  return useMemo(() => {
    const mine = custom.map((c) => ({ ...c, custom: true }));
    if (mode === "mine") return [...KNOWN_LOCATIONS, ...mine];
    const seen = new Set(mine.map((c) => c.id));
    const theirs: ILocation[] = [];
    for (const f of friends) {
      for (const c of f.custom) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        theirs.push({ ...c, custom: true, owner: f.name });
      }
    }
    return [...KNOWN_LOCATIONS, ...mine, ...theirs];
  }, [custom, mode, friends]);
};

export interface IKindCount {
  readonly total: number;
  readonly found: number;
}

/** Totals and found counts per category key, with "found" as the current view mode defines it. */
export const useKindCounts = (): ReadonlyMap<string, IKindCount> => {
  const all = useAllLocations();
  const { isFound } = useFoundView();
  return useMemo(() => {
    const counts = new Map<string, { total: number; found: number }>(
      CATEGORIES.map((c) => [c.key, { total: 0, found: 0 }]),
    );
    for (const l of all) {
      const c = counts.get(l.kind);
      if (!c) continue;
      c.total++;
      if (isFound(l.id)) c.found++;
    }
    return counts;
  }, [all, isFound]);
};
