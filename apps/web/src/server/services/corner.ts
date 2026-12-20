import { flairs } from "../repositories/profile";
import type { z } from "zod";
import * as c from "@guild/shared/src/corner";
import { atomic, type Account } from "../repositories/users";
import * as repo from "../repositories/corner";
import { hydrate, type Viewer } from "../repositories/feed";
import { audience, publish, scoped, toPublicPost } from "./feed";
import { Denied } from "./auth";

function permissions(user: Account) {
  const canRespond = user.roles.some((r) => r.role === "COLLEGE_REP");
  const canReopen = user.roles.some((r) => r.role === "MODERATOR");
  return { canRespond, canReopen, canAdvance: canRespond || canReopen };
}
async function questions(u: Viewer, ids: string[]) {
  const [rows, metas] = await Promise.all([
    hydrate(u, ids),
    repo.metadata(u, ids),
  ]);
  return rows.map((row) => {
    const meta = metas.find((m) => m.postId === row.id);
    if (!meta) throw new Denied("NOT_FOUND", 404);
    return c.question.parse({
      post: toPublicPost(row, u),
      status: meta.status,
      isOfficial: meta.isOfficial,
      resolvedAt: meta.resolvedAt?.toISOString() ?? null,
      support: row.score + row.commentCount,
      responses: meta.responses.map((r) => ({
        id: r.id,
        body: r.body,
        isVerified: r.isVerified,
        createdAt: r.createdAt.toISOString(),
        name: r.rep.profile?.fullName ?? "College representative",
        role: "COLLEGE_REP",
        badges: flairs(r.rep),
      })),
    });
  });
}
export async function list(user: Account, q: c.Query) {
  const { viewer } = await audience(user);
  const rows = await repo.ids(viewer, q);
  const ids = rows.slice(0, q.limit).map((r) => r.postId);
  return c.list.parse({
    data: await questions(viewer, ids),
    nextCursor: rows.length > q.limit ? ids.at(-1) : null,
    ...permissions(user),
  });
}
export async function board(user: Account) {
  const { viewer } = await audience(user);
  return c.board.parse(await repo.snapshot(viewer));
}
export function ask(user: Account, input: z.infer<typeof c.create>) {
  return atomic(async () => {
    const p = await publish(user, c.create.parse(input));
    await repo.create(p.id);
    return c.question.parse({
      post: p,
      status: "OPEN",
      resolvedAt: null,
      isOfficial: false,
      support: 0,
      responses: [],
    });
  });
}
function mutate(
  user: Account,
  id: string,
  work: (u: Viewer, state: c.Status) => Promise<void>,
) {
  return scoped(user, id, true, async (u, p) => {
    if (p.type !== "QUESTION" || p.visibility !== "COLLEGE" || p.communityId)
      throw new Denied("NOT_FOUND", 404);
    const [meta] = await repo.metadata(u, [id]);
    if (!meta) throw new Denied("NOT_FOUND", 404);
    await work(u, meta.status);
    return (await questions(u, [id]))[0];
  });
}
export async function change(
  user: Account,
  id: string,
  { status }: z.infer<typeof c.change>,
) {
  const rights = permissions(user);
  if (!rights.canAdvance) throw new Denied("FORBIDDEN", 403);
  return mutate(user, id, async (u, current) => {
    if (current === "RESOLVED" && status === "OPEN") {
      if (!rights.canReopen) throw new Denied("FORBIDDEN", 403);
    } else if (c.advance[current] !== status)
      throw new Denied("VALIDATION", 400);
    await repo.change(u, id, status);
  });
}
export async function respond(
  user: Account,
  id: string,
  { body }: z.infer<typeof c.reply>,
) {
  if (!permissions(user).canRespond) throw new Denied("FORBIDDEN", 403);
  return mutate(user, id, (u) => repo.respond(u, id, body));
}
