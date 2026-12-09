import { CODE_ALPHABET, CODE_LENGTH, LIMITS, cleanName, isGroupCode, normaliseCode, parseProgress } from "../shared/group";
import type { Result } from "./GroupRoom";

export { GroupRoom } from "./GroupRoom";

/**
 * Group sync API. Every route is under /api; the app itself is static assets.
 *
 *   POST   /api/groups              { name }  -> 201 { code, memberId, token }
 *   POST   /api/groups/:code/join   { name }  -> 201 { code, memberId, token }
 *   GET    /api/groups/:code                  -> 200 { code, members }
 *   PUT    /api/groups/:code/me     progress  -> 200 { updatedAt }
 *   PATCH  /api/groups/:code/me     { name }  -> 204
 *   DELETE /api/groups/:code/me               -> 204
 *
 * Routes under a code except join need `Authorization: Bearer <token>`.
 */

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const error = (status: number, message: string) => json({ error: message }, status);
const fromResult = <T>(r: Result<T>, status = 200): Response =>
  r.ok ? (r.value === null ? new Response(null, { status: 204 }) : json(r.value, status)) : error(r.status, r.error);

// 32 symbols divide 256 evenly, so `byte % 32` is unbiased.
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join(
    "",
  );

const bearer = (request: Request) => /^Bearer (\S+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? "";

/** Parses a JSON body up to the size limit. Returns a Response on failure. */
const readJson = async (request: Request): Promise<unknown | Response> => {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) {
    return error(415, "Send Content-Type: application/json.");
  }
  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > LIMITS.bodyBytes) return error(413, "Body too large.");
  const text = await request.text();
  if (text.length > LIMITS.bodyBytes) return error(413, "Body too large.");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return error(400, "Body is not valid JSON.");
  }
};

const readName = async (request: Request): Promise<string | Response> => {
  const body = await readJson(request);
  if (body instanceof Response) return body;
  const name = cleanName((body as { name?: unknown } | null)?.name);
  return name ?? error(400, `Name must be 1 to ${LIMITS.nameLength} characters on one line.`);
};

const limited = async (limiter: RateLimit, key: string) => !(await limiter.limit({ key })).success;
const tooMany = () => error(429, "Too many requests. Wait a minute and try again.");

const handle = async (request: Request, env: Env, ctx: ExecutionContext): Promise<Response> => {
  const { pathname } = new URL(request.url);
  const parts = pathname.split("/").filter(Boolean); // ["api", "groups", code?, action?]
  if (parts[0] !== "api" || parts[1] !== "groups" || parts.length > 4) return error(404, "Not found.");
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";

  // POST /api/groups
  if (parts.length === 2) {
    if (request.method !== "POST") return error(405, "Use POST.");
    if (await limited(env.JOIN_LIMITER, ip)) return tooMany();
    const name = await readName(request);
    if (name instanceof Response) return name;
    // With 60 bits a collision is practically impossible, but a retry costs nothing.
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = newCode();
      const r = await ctx.exports.GroupRoom.getByName(code).create(name);
      if (r.ok) return json({ code, ...r.value }, 201);
      if (r.status !== 409) return fromResult(r);
    }
    return error(503, "Could not create a group. Try again.");
  }

  const code = normaliseCode(parts[2]);
  if (!isGroupCode(code)) return error(404, "No group with that code.");
  const room = ctx.exports.GroupRoom.getByName(code);
  const action = parts[3];

  if (action === "join") {
    if (request.method !== "POST") return error(405, "Use POST.");
    if (await limited(env.JOIN_LIMITER, ip)) return tooMany();
    const name = await readName(request);
    if (name instanceof Response) return name;
    const r = await room.join(name);
    return r.ok ? json({ code, ...r.value }, 201) : error(r.status, r.error);
  }

  const token = bearer(request);
  if (!token) return error(401, "Missing member token.");
  if (await limited(env.SYNC_LIMITER, code)) return tooMany();

  if (action === undefined) {
    if (request.method !== "GET") return error(405, "Use GET.");
    return fromResult(await room.snapshot(token, code));
  }

  if (action === "me") {
    switch (request.method) {
      case "PUT": {
        const body = await readJson(request);
        if (body instanceof Response) return body;
        const progress = parseProgress(body);
        if (typeof progress === "string") return error(400, progress);
        return fromResult(await room.update(token, progress));
      }
      case "PATCH": {
        const name = await readName(request);
        if (name instanceof Response) return name;
        return fromResult(await room.rename(token, name));
      }
      case "DELETE":
        return fromResult(await room.leave(token));
      default:
        return error(405, "Use PUT, PATCH or DELETE.");
    }
  }

  return error(404, "Not found.");
};

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env, ctx);
    } catch (e) {
      console.error("Unhandled error", e);
      return error(500, "Something went wrong.");
    }
  },
} satisfies ExportedHandler<Env>;
