import { db, atomic } from "./users";
export function auditedAuthor(
  collegeId: string,
  actorId: string,
  targetId: string,
  reason: string,
) {
  return atomic(async () => {
    const where = {
      collegeId,
      id: targetId,
      type: "CONFESSION" as const,
      visibility: "COLLEGE" as const,
      isAnonymous: true,
      status: "ACTIVE",
      deletedAt: null,
    };
    if (!(await db().post.findFirst({ where, select: { id: true } })))
      return null;
    await db().auditLog.create({
      data: { actorId, collegeId, targetId, action: "DEANONYMIZE: " + reason },
    });
    return db().post.findFirst({ where, select: { authorId: true } });
  });
}
