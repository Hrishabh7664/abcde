import type { Input, Edit, Query } from "@guild/shared/src/tech-club";
import { db, atomic } from "./users";
const include = {
  author: {
    select: {
      profile: { select: { fullName: true } },
      badges: {
        select: { badge: { select: { key: true, name: true, icon: true } } },
      },
    },
  },
} as const;
const scope = (collegeId: string) => ({ collegeId, deletedAt: null });
export async function list(collegeId: string, q: Query) {
  const where = scope(collegeId);
  if (
    q.cursor &&
    !(await db().techClubPost.findFirst({ where: { ...where, id: q.cursor } }))
  )
    return [];
  return db().techClubPost.findMany({
    where,
    include,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: q.limit + 1,
    ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
  });
}
export function detail(collegeId: string, id: string) {
  return db().techClubPost.findFirst({
    where: { ...scope(collegeId), id },
    include,
  });
}
function audit(
  collegeId: string,
  actorId: string,
  targetId: string,
  action: string,
) {
  return db().auditLog.create({
    data: { collegeId, actorId, targetId, action },
  });
}
export function create(collegeId: string, actorId: string, input: Input) {
  return atomic(async () => {
    const row = await db().techClubPost.create({
      data: { collegeId, authorId: actorId, ...input },
      include,
    });
    await audit(collegeId, actorId, row.id, "TECH_CREATE");
    return row;
  });
}
export function change(
  collegeId: string,
  actorId: string,
  id: string,
  input: Edit | null,
) {
  return atomic(async () => {
    const result = await db().techClubPost.updateMany({
      where: { ...scope(collegeId), id },
      data: input ?? { deletedAt: new Date() },
    });
    if (!result.count) return false;
    await audit(collegeId, actorId, id, input ? "TECH_EDIT" : "TECH_DELETE");
    return true;
  });
}
export function grant(collegeId: string, actorId: string, id: string) {
  return atomic(async () => {
    const target = await db().user.findFirst({
      where: { id, collegeId, roles: { some: { role: "STUDENT" } } },
      select: { id: true },
    });
    if (!target) return false;
    const result = await db().userRole.createMany({
      data: [{ userId: id, role: "MAINTAINER" }],
      skipDuplicates: true,
    });
    if (result.count) await audit(collegeId, actorId, id, "GRANT_MAINTAINER");
    return true;
  });
}
