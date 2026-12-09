import { useMemo } from "react";
import type { IGroupMember } from "../../shared/group";
import { friendsOf, useGroup, type CompareStatus, type IGroupPrefs, type ViewMode } from "./group";
import { useTracker } from "./tracker";

/**
 * How found-ness reads on the map in the current view mode:
 *
 * - mine: only your own finds count.
 * - group: a location is found once anyone in the group (that you show) found it.
 * - compare: each location gets a status (both, only you, only friends, nobody),
 *   and the layers choose which statuses are drawn.
 */
export interface IFoundView {
  readonly mode: ViewMode;
  readonly inGroup: boolean;
  /** Friends shown in the group and compare views. */
  readonly friends: readonly IGroupMember[];
  readonly layers: IGroupPrefs["layers"];
  /** Names of shown friends who found each location. */
  readonly finders: ReadonlyMap<string, readonly string[]>;
  readonly isMine: (id: string) => boolean;
  readonly statusOf: (id: string) => CompareStatus;
  /** Whether the location counts as found in this mode (compare counts yours). */
  readonly isFound: (id: string) => boolean;
}

export const useFoundView = (): IFoundView => {
  const { found } = useTracker();
  const { membership, snapshot, prefs } = useGroup();

  return useMemo(() => {
    const inGroup = membership !== null;
    const mode: ViewMode = inGroup ? prefs.mode : "mine";
    const hidden = new Set(prefs.hiddenFriends);
    const friends = friendsOf({ membership, snapshot }).filter((f) => !hidden.has(f.id));

    const finders = new Map<string, string[]>();
    for (const f of friends) {
      for (const id of Object.keys(f.found)) {
        const names = finders.get(id);
        if (names) names.push(f.name);
        else finders.set(id, [f.name]);
      }
    }

    const isMine = (id: string) => Boolean(found[id]);
    const statusOf = (id: string): CompareStatus => {
      const me = isMine(id);
      const them = finders.has(id);
      return me && them ? "both" : me ? "mine" : them ? "theirs" : "none";
    };
    const isFound = mode === "group" ? (id: string) => isMine(id) || finders.has(id) : isMine;

    return { mode, inGroup, friends, layers: prefs.layers, finders, isMine, statusOf, isFound };
  }, [found, membership, snapshot, prefs]);
};
