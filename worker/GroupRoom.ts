import { DurableObject } from "cloudflare:workers";
import { LIMITS, type IGroupMember, type IGroupSnapshot, type IMemberProgress } from "../shared/group";

export type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly status: number; readonly error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (status: number, error: string): Result<never> => ({ ok: false, status, error });

interface IMemberRow extends Record<string, SqlStorageValue> {
  id: string;
  name: string;
  found_json: string;
  custom_json: string;
  updated_at: string;
}

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const sha256 = async (text: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toBase64Url(new Uint8Array(digest));
};

/**
 * One group of friends: its members and each member's own progress.
 *
 * Every member writes only their own row, so concurrent uploads from different
 * people never conflict. Members are identified by a random bearer token; only
 * its SHA-256 is stored, so a leaked database does not let anyone impersonate a member.
 */
export class GroupRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => this.migrate());
  }

  private migrate() {
    this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS members (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          found_json TEXT NOT NULL DEFAULT '{}',
          custom_json TEXT NOT NULL DEFAULT '[]',
          joined_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
  }

  private get sql() {
    return this.ctx.storage.sql;
  }

  private exists(): boolean {
    return this.sql.exec("SELECT 1 FROM meta WHERE key = 'created_at'").toArray().length > 0;
  }

  private memberCount(): number {
    return this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM members").one().n;
  }

  /**
   * Makes a member id and token. Async (hashing), so callers do this before their
   * checks: the checks and the insert then run with no await between them, and no
   * other request can slip in and, for example, take the last free place.
   */
  private async newCredentials() {
    const memberId = crypto.randomUUID();
    const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    return { memberId, token, tokenHash: await sha256(token) };
  }

  private insertMember(name: string, c: { memberId: string; tokenHash: string }) {
    const now = new Date().toISOString();
    this.sql.exec(
      "INSERT INTO members (id, name, token_hash, joined_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      c.memberId,
      name,
      c.tokenHash,
      now,
      now,
    );
  }

  private async memberFor(token: string): Promise<string | null> {
    if (!token) return null;
    const hash = await sha256(token);
    const row = this.sql.exec<{ id: string }>("SELECT id FROM members WHERE token_hash = ?", hash).toArray()[0];
    return row?.id ?? null;
  }

  /** Starts the group with its first member. Fails if the code is already taken. */
  async create(name: string): Promise<Result<{ memberId: string; token: string }>> {
    const c = await this.newCredentials();
    if (this.exists()) return fail(409, "Group code already in use.");
    this.sql.exec("INSERT INTO meta (key, value) VALUES ('created_at', ?)", new Date().toISOString());
    this.insertMember(name, c);
    return ok({ memberId: c.memberId, token: c.token });
  }

  async join(name: string): Promise<Result<{ memberId: string; token: string }>> {
    const c = await this.newCredentials();
    if (!this.exists()) return fail(404, "No group with that code.");
    if (this.memberCount() >= LIMITS.members) return fail(409, `Groups are limited to ${LIMITS.members} members.`);
    this.insertMember(name, c);
    return ok({ memberId: c.memberId, token: c.token });
  }

  async snapshot(token: string, code: string): Promise<Result<IGroupSnapshot>> {
    if (!(await this.memberFor(token))) return fail(401, "Not a member of this group.");
    const members: IGroupMember[] = this.sql
      .exec<IMemberRow>("SELECT id, name, found_json, custom_json, updated_at FROM members ORDER BY joined_at")
      .toArray()
      .map((r) => ({
        id: r.id,
        name: r.name,
        found: JSON.parse(r.found_json) as IGroupMember["found"],
        custom: JSON.parse(r.custom_json) as IGroupMember["custom"],
        updatedAt: r.updated_at,
      }));
    return ok({ code, members });
  }

  /** Replaces the caller's progress. Input must already be validated by `parseProgress`. */
  async update(token: string, progress: IMemberProgress): Promise<Result<{ updatedAt: string }>> {
    const id = await this.memberFor(token);
    if (!id) return fail(401, "Not a member of this group.");
    const updatedAt = new Date().toISOString();
    this.sql.exec(
      "UPDATE members SET found_json = ?, custom_json = ?, updated_at = ? WHERE id = ?",
      JSON.stringify(progress.found),
      JSON.stringify(progress.custom),
      updatedAt,
      id,
    );
    return ok({ updatedAt });
  }

  async rename(token: string, name: string): Promise<Result<null>> {
    const id = await this.memberFor(token);
    if (!id) return fail(401, "Not a member of this group.");
    this.sql.exec("UPDATE members SET name = ? WHERE id = ?", name, id);
    return ok(null);
  }

  /** Removes the caller and their progress. The last member out deletes the group. */
  async leave(token: string): Promise<Result<null>> {
    const id = await this.memberFor(token);
    if (!id) return fail(401, "Not a member of this group.");
    this.sql.exec("DELETE FROM members WHERE id = ?", id);
    if (this.memberCount() === 0) {
      await this.ctx.storage.deleteAll();
      this.migrate(); // this instance may get more calls before it is evicted
    }
    return ok(null);
  }
}
