import { useSyncExternalStore } from "react";
import { DEFAULT_VISIBLE_KINDS } from "../data";

/**
 * Everything the user has changed, persisted to localStorage.
 *
 * Kept as plain JSON with timestamps and stable ids so it can later be merged
 * with a shared copy (friends' updates) without a format change.
 */
export interface ICustomLocation {
  readonly id: string;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly description?: string;
  readonly createdAt: string;
}

export interface ITrackerState {
  readonly version: 1;
  /** Location id -> ISO time it was marked found. */
  readonly found: Readonly<Record<string, string>>;
  readonly custom: readonly ICustomLocation[];
  readonly visibleKinds: readonly string[];
  readonly hideFound: boolean;
}

const STORAGE_KEY = "gta6-tracker:v1";

const DEFAULT_STATE: ITrackerState = {
  version: 1,
  found: {},
  custom: [],
  visibleKinds: DEFAULT_VISIBLE_KINDS,
  hideFound: false,
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const isCustomLocation = (v: unknown): v is ICustomLocation =>
  isRecord(v) &&
  typeof v.id === "string" &&
  typeof v.kind === "string" &&
  typeof v.name === "string" &&
  Number.isFinite(v.x) &&
  Number.isFinite(v.y) &&
  typeof v.createdAt === "string" &&
  (v.description === undefined || typeof v.description === "string");

/** Reads stored state, keeping whatever parts are valid. Never throws. */
const parse = (raw: string | null): ITrackerState => {
  if (!raw) return DEFAULT_STATE;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== 1) return DEFAULT_STATE;
    const found = isRecord(data.found)
      ? Object.fromEntries(Object.entries(data.found).filter(([, at]) => typeof at === "string"))
      : {};
    return {
      version: 1,
      found: found as Record<string, string>,
      custom: Array.isArray(data.custom) ? data.custom.filter(isCustomLocation) : [],
      visibleKinds: Array.isArray(data.visibleKinds)
        ? data.visibleKinds.filter((k): k is string => typeof k === "string")
        : DEFAULT_STATE.visibleKinds,
      hideFound: typeof data.hideFound === "boolean" ? data.hideFound : false,
    };
  } catch {
    return DEFAULT_STATE;
  }
};

const readStorage = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage disabled (private mode, policy)
  }
};

let state = parse(readStorage());
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const setState = (update: (s: ITrackerState) => ITrackerState) => {
  state = update(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Could not save progress to localStorage", error);
  }
  emit();
};

// Another tab changed the data: pick it up.
window.addEventListener("storage", (e) => {
  if (e.key !== STORAGE_KEY) return;
  state = parse(e.newValue);
  emit();
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useTracker = (): ITrackerState => useSyncExternalStore(subscribe, () => state);

/** For non-React code (group sync) that needs to follow changes. */
export const getTrackerState = (): ITrackerState => state;
export const subscribeTracker = subscribe;

/**
 * Downloads the saved state as a JSON file.
 *
 * The file is the stored state plus `exportedAt`, so the same `parse` that reads
 * localStorage can read it back for a future import.
 */
const downloadBackup = () => {
  const now = new Date();
  const body = JSON.stringify({ ...state, exportedAt: now.toISOString() }, null, 2);
  const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  // Local date, so an evening export isn't stamped with tomorrow's UTC date.
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  a.download = `gta6-tracker-${day}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  // Revoke after the click has been handled, or some browsers cancel the download.
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

export const tracker = {
  exportJson: downloadBackup,
  setFound(id: string, found: boolean) {
    setState((s) => {
      const next = { ...s.found };
      if (found) next[id] = new Date().toISOString();
      else delete next[id];
      return { ...s, found: next };
    });
  },
  setVisibleKinds(visibleKinds: readonly string[]) {
    setState((s) => ({ ...s, visibleKinds }));
  },
  setHideFound(hideFound: boolean) {
    setState((s) => ({ ...s, hideFound }));
  },
  addCustom(location: Omit<ICustomLocation, "id" | "createdAt">): ICustomLocation {
    const created: ICustomLocation = {
      ...location,
      id: `custom-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    setState((s) => ({
      ...s,
      custom: [...s.custom, created],
      // Make sure the new marker is visible.
      visibleKinds: s.visibleKinds.includes(created.kind) ? s.visibleKinds : [...s.visibleKinds, created.kind],
    }));
    return created;
  },
  removeCustom(id: string) {
    setState((s) => {
      const found = { ...s.found };
      delete found[id];
      return { ...s, found, custom: s.custom.filter((c) => c.id !== id) };
    });
  },
};
