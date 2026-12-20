import { db } from "./users";
export function parent(collegeId: string, id: string) {
  return db().comment.findFirst({
    where: {
      id,
      deletedAt: null,
      post: { collegeId, deletedAt: null, status: "ACTIVE" },
    },
    select: { postId: true },
  });
}
export async function lockComment(postId: string, id: string) {
  const rows = await db().$queryRaw<
    { authorId: string }[]
  >`SELECT "authorId" FROM "Comment" WHERE id=${id} AND "postId"=${postId} AND "deletedAt" IS NULL FOR UPDATE`;
  return rows[0];
}
export async function state(userId: string, commentId: string) {
  const [count, mark] = await Promise.all([
    db().helpfulMark.count({ where: { commentId } }),
    db().helpfulMark.findUnique({
      where: { userId_commentId: { userId, commentId } },
    }),
  ]);
  return { count, isHelpfulByMe: !!mark };
}
export async function add(userId: string, commentId: string) {
  await db().helpfulMark.createMany({
    data: [{ userId, commentId }],
    skipDuplicates: true,
  });
  return state(userId, commentId);
}
export async function remove(userId: string, commentId: string) {
  return (await db().helpfulMark.deleteMany({ where: { userId, commentId } }))
    .count;
}
