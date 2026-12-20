import type { z } from "zod";
import * as c from "@campus/shared/src/communities";
import * as repo from "../repositories/communities";
import { atomic, type Account } from "../repositories/users";
import { Denied } from "./auth";
type Row = Awaited<ReturnType<typeof repo.find>>;
function serialize(u: Account, row: Row) {
  if (!row) throw new Denied("NOT_FOUND", 404);
  const { id, slug, name, description, visibility, isAutoJoin, kind } = row;
  const joined = !!row.members.length;
  if (u.collegeId !== row.collegeId || (!joined && visibility !== "PUBLIC"))
    throw new Denied("NOT_FOUND", 404);
  return c.group.parse({
    id,
    slug,
    name,
    description,
    visibility,
    isAutoJoin,
    kind,
    joined,
    owner: row.createdById === u.id,
    memberCount: row._count.members,
  });
}
export async function list(u: Account, q: c.Filter) {
  const rows = await repo.list(u, q);
  const data = rows.slice(0, q.limit).map((row) => serialize(u, row));
  return c.groups.parse({
    data,
    nextCursor: rows.length > q.limit ? data.at(-1)?.id : null,
  });
}
export async function create(u: Account, input: z.infer<typeof c.createGroup>) {
  if (
    !u.roles.some((r) => r.role === "STUDENT") ||
    input.visibility !== "PUBLIC"
  )
    throw new Denied("FORBIDDEN", 403);
  const row = await repo.create(u, input);
  if (!row) throw new Denied("CONFLICT", 409);
  return serialize(u, row);
}
export async function detail(u: Account, slug: string) {
  return serialize(u, await repo.find(u, { slug }));
}
async function byId(u: Account, id: string) {
  return serialize(u, await repo.find(u, { id }));
}
export function membership(u: Account, id: string, joining: boolean) {
  return atomic(async () => {
    const group = await byId(u, id);
    if (
      group.isAutoJoin ||
      group.visibility !== "PUBLIC" ||
      group.kind !== "PUBLIC"
    )
      throw new Denied("FORBIDDEN", 403);
    if (joining) await repo.join(u, id, group.owner);
    else await repo.leave(u, id);
    return byId(u, id);
  });
}
export async function edit(u: Account, id: string, input: c.Details) {
  const g = await byId(u, id);
  if (!g.owner || g.kind !== "PUBLIC") throw new Denied("FORBIDDEN", 403);
  await repo.edit(u, id, input);
  return byId(u, id);
}
export function remove(
  u: Account,
  id: string,
  input: z.infer<typeof c.removal>,
) {
  return atomic(async () => {
    const g = await byId(u, id);
    if (!g.owner || !g.joined || g.kind !== "PUBLIC")
      throw new Denied("FORBIDDEN", 403);
    if (!(await repo.remove(u, id, input.postId, input.reason)))
      throw new Denied("NOT_FOUND", 404);
    return { ok: true as const };
  });
}
