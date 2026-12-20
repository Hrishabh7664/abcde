import { db } from "./users";
export async function acceptedFriends(userId: string) {
  const owner = await db().user.findUnique({
    where: { id: userId },
    select: { collegeId: true },
  });
  if (!owner) return [];
  const collegeId = owner.collegeId;
  const rows = await db().friendship.findMany({
    where: {
      OR: [
        { userAId: userId, userB: { collegeId } },
        { userBId: userId, userA: { collegeId } },
      ],
    },
    select: { userAId: true, userBId: true },
  });
  return rows.map((row) =>
    row.userAId === userId ? row.userBId : row.userAId,
  );
}
