import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { LIMITS, type IGroupSnapshot, type IMembership } from "../shared/group";

const BASE = "http://tracker.test/api/groups";

const call = (path: string, init: { method?: string; token?: string; body?: unknown; ip?: string } = {}) =>
  exports.default.fetch(`${BASE}${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: {
      // A fresh IP per call keeps the join rate limit out of the way unless a test wants it.
      "CF-Connecting-IP": init.ip ?? crypto.randomUUID(),
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

const createGroup = async (name = "Lucia") => {
  const res = await call("", { body: { name } });
  expect(res.status).toBe(201);
  return (await res.json()) as IMembership;
};

const join = async (code: string, name = "Jason") => {
  const res = await call(`/${code}/join`, { body: { name } });
  expect(res.status).toBe(201);
  return (await res.json()) as IMembership;
};

const progress = {
  found: { "clothing-001": "2026-12-01T10:00:00.000Z", "tattoo-001": "2026-12-02T10:00:00.000Z" },
  custom: [
    { id: "custom-abc", kind: "other", x: 10.5, y: -20, name: "Stash", createdAt: "2026-12-01T10:00:00.000Z" },
  ],
};

describe("group API", () => {
  it("creates a group, lets a friend join, and shares each member's progress", async () => {
    const lucia = await createGroup("Lucia");
    expect(lucia.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);

    const jason = await join(lucia.code.toLowerCase().replace(/(.{4})/g, "$1-"), "Jason");
    expect(jason.code).toBe(lucia.code);

    const put = await call(`/${lucia.code}/me`, { method: "PUT", token: lucia.token, body: progress });
    expect(put.status).toBe(200);

    const res = await call(`/${lucia.code}`, { token: jason.token });
    expect(res.status).toBe(200);
    const snap = (await res.json()) as IGroupSnapshot;
    expect(snap.members.map((m) => m.name)).toEqual(["Lucia", "Jason"]);
    expect(snap.members[0]).toMatchObject({ id: lucia.memberId, ...progress });
    expect(snap.members[1]).toMatchObject({ id: jason.memberId, found: {}, custom: [] });
  });

  it("keeps groups separate", async () => {
    const a = await createGroup();
    const b = await createGroup();
    expect(a.code).not.toBe(b.code);
    expect((await call(`/${b.code}`, { token: a.token })).status).toBe(401);
  });

  it("rejects missing or wrong tokens", async () => {
    const { code } = await createGroup();
    expect((await call(`/${code}`)).status).toBe(401);
    expect((await call(`/${code}`, { token: "not-a-token" })).status).toBe(401);
    expect((await call(`/${code}/me`, { method: "PUT", token: "nope", body: progress })).status).toBe(401);
  });

  it("returns 404 for unknown or malformed codes", async () => {
    expect((await call("/ZZZZZZZZZZZZ/join", { body: { name: "x" } })).status).toBe(404);
    expect((await call("/short/join", { body: { name: "x" } })).status).toBe(404);
    expect((await call("/ILLEGALCODE0", { token: "x" })).status).toBe(404);
  });

  it("validates names", async () => {
    for (const name of ["", "   ", "a".repeat(LIMITS.nameLength + 1), "two\nlines", 42]) {
      expect((await call("", { body: { name } })).status).toBe(400);
    }
    const res = await call("", { method: "POST", body: undefined });
    expect(res.status).toBe(415);
  });

  it("validates uploads and stores only known fields", async () => {
    const { code, token } = await createGroup();
    const bad = [
      { found: [], custom: [] },
      { found: { "bad id!": "2026-12-01T00:00:00Z" }, custom: [] },
      { found: { ok: "not a date" }, custom: [] },
      { found: {}, custom: [{ ...progress.custom[0], x: "1" }] },
      { found: {}, custom: [{ ...progress.custom[0], name: "x".repeat(LIMITS.customNameLength + 1) }] },
    ];
    for (const body of bad) {
      expect((await call(`/${code}/me`, { method: "PUT", token, body })).status).toBe(400);
    }

    const extra = { ...progress, admin: true, custom: [{ ...progress.custom[0], colour: "red" }] };
    expect((await call(`/${code}/me`, { method: "PUT", token, body: extra })).status).toBe(200);
    const snap = (await (await call(`/${code}`, { token })).json()) as IGroupSnapshot;
    expect(snap.members[0]).not.toHaveProperty("admin");
    expect(snap.members[0].custom[0]).not.toHaveProperty("colour");
  });

  it("caps group size", async () => {
    const { code } = await createGroup();
    for (let i = 1; i < LIMITS.members; i++) await join(code, `Friend ${i}`);
    expect((await call(`/${code}/join`, { body: { name: "One too many" } })).status).toBe(409);
  });

  it("renames and leaves; the last member out deletes the group", async () => {
    const lucia = await createGroup("Lucia");
    const jason = await join(lucia.code);

    expect((await call(`/${lucia.code}/me`, { method: "PATCH", token: jason.token, body: { name: "J" } })).status).toBe(
      204,
    );
    expect((await call(`/${lucia.code}/me`, { method: "DELETE", token: lucia.token })).status).toBe(204);
    // A departed member's token stops working.
    expect((await call(`/${lucia.code}`, { token: lucia.token })).status).toBe(401);

    const snap = (await (await call(`/${lucia.code}`, { token: jason.token })).json()) as IGroupSnapshot;
    expect(snap.members.map((m) => m.name)).toEqual(["J"]);

    expect((await call(`/${lucia.code}/me`, { method: "DELETE", token: jason.token })).status).toBe(204);
    expect((await call(`/${lucia.code}/join`, { body: { name: "Late" } })).status).toBe(404);
  });

  it("rate-limits creating groups from one IP", async () => {
    const statuses = [];
    for (let i = 0; i < 15; i++) statuses.push((await call("", { body: { name: "Spam" }, ip: "203.0.113.9" })).status);
    expect(statuses).toContain(429);
  });

  it("only serves /api/groups", async () => {
    expect((await exports.default.fetch("http://tracker.test/api/other")).status).toBe(404);
  });
});
