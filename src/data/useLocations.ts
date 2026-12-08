import { useMemo } from "react";
import { CATEGORIES, KNOWN_LOCATIONS, type ILocation } from "./index";
import { useTracker } from "../store/tracker";

/** The dataset plus the user's own markers. */
export const useAllLocations = (): readonly ILocation[] => {
  const { custom } = useTracker();
  return useMemo(() => [...KNOWN_LOCATIONS, ...custom.map((c) => ({ ...c, custom: true }))], [custom]);
};

export interface IKindCount {
  readonly total: number;
  readonly found: number;
}

/** Totals and found counts per category key. */
export const useKindCounts = (): ReadonlyMap<string, IKindCount> => {
  const all = useAllLocations();
  const { found } = useTracker();
  return useMemo(() => {
    const counts = new Map<string, { total: number; found: number }>(
      CATEGORIES.map((c) => [c.key, { total: 0, found: 0 }]),
    );
    for (const l of all) {
      const c = counts.get(l.kind);
      if (!c) continue;
      c.total++;
      if (found[l.id]) c.found++;
    }
    return counts;
  }, [all, found]);
};
