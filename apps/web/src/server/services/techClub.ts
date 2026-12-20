import { flairs } from "../repositories/profile";
import * as schema from "@guild/shared/src/tech-club";
import { ok } from "@guild/shared/src/feed";
import type { Account } from "../repositories/users";
import { atomic } from "../repositories/users";
import * as repo from "../repositories/techClub";
import { Denied } from "./auth";
const canWrite = (user: Account) =>
  user.roles.some((r) => r.role === "MAINTAINER");
function requireWriter(user: Account) {
  if (!canWrite(user)) throw new Denied("FORBIDDEN", 403);
}
function serialize(row: Awaited<ReturnType<typeof repo.detail>>) {
  if (!row) throw new Denied("NOT_FOUND", 404);
  return schema.post.parse({
    id: row.id,
    title: row.title,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    authorName: row.author.profile?.fullName ?? "Maintainer",
    badges: flairs(row.author),
  });
}
export async function list(user: Account, q: schema.Query) {
  const rows = await repo.list(user.collegeId, q);
  const data = rows.slice(0, q.limit).map(serialize);
  return schema.list.parse({
    data,
    nextCursor: rows.length > q.limit ? data.at(-1)?.id : null,
    canWrite: canWrite(user),
  });
}
export async function detail(user: Account, id: string) {
  return serialize(await repo.detail(user.collegeId, id));
}
export async function create(user: Account, input: schema.Input) {
  requireWriter(user);
  return serialize(await repo.create(user.collegeId, user.id, input));
}
export async function edit(user: Account, id: string, input: schema.Edit) {
  requireWriter(user);
  return atomic(async () => {
    if (!(await repo.change(user.collegeId, user.id, id, input)))
      throw new Denied("NOT_FOUND", 404);
    return detail(user, id);
  });
}
export async function remove(user: Account, id: string) {
  requireWriter(user);
  if (!(await repo.change(user.collegeId, user.id, id, null)))
    throw new Denied("NOT_FOUND", 404);
  return ok.parse({ ok: true });
}
export async function grant(user: Account, id: string) {
  if (!user.roles.some((r) => r.role === "ADMIN"))
    throw new Denied("FORBIDDEN", 403);
  if (!(await repo.grant(user.collegeId, user.id, id)))
    throw new Denied("NOT_FOUND", 404);
  return ok.parse({ ok: true });
}
