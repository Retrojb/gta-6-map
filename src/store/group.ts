import { useSyncExternalStore } from "react";
import type { IGroupMember, IGroupSnapshot, IMembership, IMemberProgress } from "../../shared/group";
import { getTrackerState, subscribeTracker } from "./tracker";

/**
 * Group membership and the friends' progress fetched from the Worker (`worker/`).
 *
 * Your own progress stays in the tracker store (localStorage) and is the source
 * of truth; this store uploads a copy of it and downloads everyone else's.
 * Each member writes only their own copy, so there is nothing to merge.
 */

export type ViewMode = "mine" | "group" | "compare";
/** How a location stands between you and the friends being compared. */
export type CompareStatus = "both" | "mine" | "theirs" | "none";

export interface IGroupPrefs {
  readonly mode: ViewMode;
  /** Friends left out of the group and compare views. */
  readonly hiddenFriends: readonly string[];
  readonly layers: Readonly<Record<CompareStatus, boolean>>;
}

interface IStoredMembership extends IMembership {
  readonly name: string;
}

export interface IGroupState {
  readonly membership: IStoredMembership | null;
  /** Last snapshot from the server, kept so friends' progress shows while offline. */
  readonly snapshot: IGroupSnapshot | null;
  readonly prefs: IGroupPrefs;
  readonly syncing: boolean;
  readonly error: string | null;
  readonly lastSyncedAt: string | null;
}

const STORAGE_KEY = "gta6-tracker:group:v1";
const PULL_EVERY_MS = 30_000;
const PUSH_DELAY_MS = 1_500;

const DEFAULT_PREFS: IGroupPrefs = {
  mode: "mine",
  hiddenFriends: [],
  layers: { both: true, mine: true, theirs: true, none: true },
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const load = (): Pick<IGroupState, "membership" | "snapshot" | "prefs" | "lastSyncedAt"> => {
  const empty = { membership: null, snapshot: null, prefs: DEFAULT_PREFS, lastSyncedAt: null };
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!isRecord(data)) return empty;
    const m = data.membership;
    const membership =
      isRecord(m) &&
      typeof m.code === "string" &&
      typeof m.memberId === "string" &&
      typeof m.token === "string" &&
      typeof m.name === "string"
        ? (m as unknown as IStoredMembership)
        : null;
    const snapshot =
      membership && isRecord(data.snapshot) && Array.isArray(data.snapshot.members)
        ? (data.snapshot as unknown as IGroupSnapshot)
        : null;
    const p = isRecord(data.prefs) ? data.prefs : {};
    const layers = isRecord(p.layers) ? p.layers : {};
    const prefs: IGroupPrefs = {
      mode: p.mode === "group" || p.mode === "compare" ? p.mode : "mine",
      hiddenFriends: Array.isArray(p.hiddenFriends)
        ? p.hiddenFriends.filter((f): f is string => typeof f === "string")
        : [],
      layers: {
        both: layers.both !== false,
        mine: layers.mine !== false,
        theirs: layers.theirs !== false,
        none: layers.none !== false,
      },
    };
    return {
      membership,
      snapshot,
      prefs: membership ? prefs : { ...prefs, mode: "mine" },
      lastSyncedAt: typeof data.lastSyncedAt === "string" ? data.lastSyncedAt : null,
    };
  } catch {
    return empty;
  }
};

let state: IGroupState = { ...load(), syncing: false, error: null };
const listeners = new Set<() => void>();

const setState = (patch: Partial<IGroupState>) => {
  state = { ...state, ...patch };
  try {
    const { membership, snapshot, prefs, lastSyncedAt } = state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ membership, snapshot, prefs, lastSyncedAt }));
  } catch (error) {
    console.error("Could not save group to localStorage", error);
  }
  listeners.forEach((l) => l());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useGroup = (): IGroupState => useSyncExternalStore(subscribe, () => state);

/** Everyone in the group except you, in join order. */
export const friendsOf = (s: Pick<IGroupState, "membership" | "snapshot">): readonly IGroupMember[] =>
  s.snapshot?.members.filter((m) => m.id !== s.membership?.memberId) ?? [];

class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const api = async <T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(`/api/groups${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the sync server. Check your connection.");
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status}).`);
  return data as T;
};

const ownProgress = (): IMemberProgress => {
  const { found, custom } = getTrackerState();
  return { found, custom };
};

/** The JSON last uploaded, so unchanged progress is not sent again. */
let lastPushed: string | null = null;

/** The server no longer knows our token: the group was deleted or we were removed. */
const dropMembership = (message: string | null) => {
  lastPushed = null;
  setState({ membership: null, snapshot: null, syncing: false, error: message, prefs: { ...state.prefs, mode: "mine" } });
};

const handleError = (e: unknown) => {
  if (e instanceof ApiError && e.status === 401) {
    dropMembership("You're no longer in that group. It may have been deleted.");
    return;
  }
  setState({ syncing: false, error: e instanceof Error ? e.message : "Sync failed." });
};

const pull = async () => {
  const m = state.membership;
  if (!m) return;
  setState({ syncing: true });
  try {
    const snapshot = await api<IGroupSnapshot>(`/${m.code}`, { token: m.token });
    if (state.membership?.token !== m.token) return; // left or switched while waiting
    setState({ snapshot, syncing: false, error: null, lastSyncedAt: new Date().toISOString() });
  } catch (e) {
    handleError(e);
  }
};

const push = async () => {
  const m = state.membership;
  if (!m) return;
  const body = JSON.stringify(ownProgress());
  if (body === lastPushed) return;
  try {
    await api(`/${m.code}/me`, { method: "PUT", body: JSON.parse(body) as unknown, token: m.token });
    lastPushed = body;
    if (state.error) setState({ error: null });
  } catch (e) {
    handleError(e);
  }
};

let pushTimer: ReturnType<typeof setTimeout> | undefined;
const schedulePush = () => {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), PUSH_DELAY_MS);
};

/** Uploads now, then downloads. Used on join, on the Sync button and at start-up. */
const syncNow = async () => {
  clearTimeout(pushTimer);
  await push();
  await pull();
};

// Follow local changes: upload a moment after the last one.
let lastTracked = getTrackerState();
subscribeTracker(() => {
  const next = getTrackerState();
  // Filter and view changes don't need uploading.
  if (next.found === lastTracked.found && next.custom === lastTracked.custom) return;
  lastTracked = next;
  if (state.membership) schedulePush();
});

// Download friends' progress regularly while the tab is visible, and on return to it.
setInterval(() => {
  if (state.membership && document.visibilityState === "visible") void syncNow();
}, PULL_EVERY_MS);
document.addEventListener("visibilitychange", () => {
  if (state.membership && document.visibilityState === "visible") void syncNow();
});
// Upload pending changes when the tab is closed or hidden.
window.addEventListener("pagehide", () => {
  const m = state.membership;
  if (!m || JSON.stringify(ownProgress()) === lastPushed) return;
  void fetch(`/api/groups/${m.code}/me`, {
    method: "PUT",
    keepalive: true,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${m.token}` },
    body: JSON.stringify(ownProgress()),
  }).catch(() => undefined);
});

if (state.membership) void syncNow();

/** Resolves true on success; on failure the message is in `error`. */
const join = async (path: string, name: string): Promise<boolean> => {
  setState({ syncing: true, error: null });
  try {
    const membership = await api<IMembership>(path, { method: "POST", body: { name } });
    lastPushed = null;
    setState({ membership: { ...membership, name }, snapshot: null, prefs: { ...state.prefs, hiddenFriends: [] } });
    await syncNow();
    return true;
  } catch (e) {
    setState({ syncing: false, error: e instanceof Error ? e.message : "Could not join." });
    return false;
  }
};

export const group = {
  /** Starts a new group and joins it. */
  create: (name: string) => join("", name),
  join: (code: string, name: string) => join(`/${encodeURIComponent(code)}/join`, name),
  sync: syncNow,
  async leave() {
    const m = state.membership;
    if (!m) return;
    try {
      await api(`/${m.code}/me`, { method: "DELETE", token: m.token });
    } catch (e) {
      // Already gone on the server is fine; anything else, stay in the group.
      if (!(e instanceof ApiError && e.status === 401)) {
        handleError(e);
        return;
      }
    }
    clearTimeout(pushTimer);
    dropMembership(null);
  },
  setMode(mode: ViewMode) {
    setState({ prefs: { ...state.prefs, mode } });
  },
  setFriendShown(id: string, shown: boolean) {
    const hidden = state.prefs.hiddenFriends.filter((f) => f !== id);
    setState({ prefs: { ...state.prefs, hiddenFriends: shown ? hidden : [...hidden, id] } });
  },
  setLayer(layer: CompareStatus, shown: boolean) {
    setState({ prefs: { ...state.prefs, layers: { ...state.prefs.layers, [layer]: shown } } });
  },
  clearError() {
    setState({ error: null });
  },
};
