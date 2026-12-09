/**
 * The group-sync contract, shared by the Worker (`worker/`) and the app (`src/`).
 * Pure TypeScript: no DOM or Workers APIs, so both builds can import it.
 */

export interface ISharedCustomLocation {
  readonly id: string;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly description?: string;
  readonly createdAt: string;
}

/** What each member uploads: their own progress, nothing else. */
export interface IMemberProgress {
  /** Location id -> ISO time it was marked found. */
  readonly found: Readonly<Record<string, string>>;
  readonly custom: readonly ISharedCustomLocation[];
}

export interface IGroupMember extends IMemberProgress {
  readonly id: string;
  readonly name: string;
  /** ISO time of the member's last upload, or of joining if they never uploaded. */
  readonly updatedAt: string;
}

export interface IGroupSnapshot {
  readonly code: string;
  readonly members: readonly IGroupMember[];
}

/** Returned by create and join. The token is shown once; the server keeps only its hash. */
export interface IMembership {
  readonly code: string;
  readonly memberId: string;
  readonly token: string;
}

export const LIMITS = {
  members: 12,
  nameLength: 32,
  found: 20_000,
  custom: 1_000,
  idLength: 100,
  customNameLength: 120,
  descriptionLength: 1_000,
  /** Request body cap in bytes. 20k found entries is about 1 MB of JSON. */
  bodyBytes: 1_500_000,
} as const;

/** Group codes: 12 characters of Crockford base32 (no I, L, O, U), about 60 bits. */
export const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 12;
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/** Upper-cases and strips spaces and dashes, so "abcd-efgh-jkmn" works. */
export const normaliseCode = (raw: string): string => raw.toUpperCase().replace(/[\s-]/g, "");
export const isGroupCode = (code: string): boolean => CODE_RE.test(code);
/** "ABCDEFGHJKMN" -> "ABCD-EFGH-JKMN", for display. */
export const formatCode = (code: string): string => code.replace(/(.{4})(?=.)/g, "$1-");

const ID_RE = /^[A-Za-z0-9_.:-]+$/;
// Control characters, including newlines; names are one line.
// oxlint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f]/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isIsoTime = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));
const isId = (v: unknown): v is string => typeof v === "string" && v.length <= LIMITS.idLength && ID_RE.test(v);

/** Trims a display name; returns null if it is empty, too long or has control characters. */
export const cleanName = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const name = v.trim();
  if (!name || name.length > LIMITS.nameLength || CONTROL_RE.test(name)) return null;
  return name;
};

/**
 * Validates an upload. Returns an error message, or the progress with only the
 * known fields kept, so nothing unexpected is stored and served to other members.
 */
export const parseProgress = (v: unknown): IMemberProgress | string => {
  if (!isRecord(v)) return "Body must be a JSON object.";
  if (!isRecord(v.found)) return "`found` must be an object.";
  if (!Array.isArray(v.custom)) return "`custom` must be an array.";

  const foundEntries = Object.entries(v.found);
  if (foundEntries.length > LIMITS.found) return `At most ${LIMITS.found} found locations.`;
  for (const [id, at] of foundEntries) {
    if (!isId(id) || !isIsoTime(at)) return `Invalid found entry "${id.slice(0, LIMITS.idLength)}".`;
  }

  if (v.custom.length > LIMITS.custom) return `At most ${LIMITS.custom} custom markers.`;
  const custom: ISharedCustomLocation[] = [];
  for (const c of v.custom) {
    if (
      !isRecord(c) ||
      !isId(c.id) ||
      !isId(c.kind) ||
      typeof c.x !== "number" ||
      typeof c.y !== "number" ||
      !Number.isFinite(c.x) ||
      !Number.isFinite(c.y) ||
      Math.abs(c.x) > 100_000 ||
      Math.abs(c.y) > 100_000 ||
      typeof c.name !== "string" ||
      c.name.length > LIMITS.customNameLength ||
      !isIsoTime(c.createdAt) ||
      (c.description !== undefined &&
        (typeof c.description !== "string" || c.description.length > LIMITS.descriptionLength))
    ) {
      return "Invalid custom marker.";
    }
    custom.push({
      id: c.id,
      kind: c.kind,
      x: c.x,
      y: c.y,
      name: c.name,
      createdAt: c.createdAt,
      ...(c.description !== undefined ? { description: c.description as string } : {}),
    });
  }

  return { found: Object.fromEntries(foundEntries) as Record<string, string>, custom };
};
