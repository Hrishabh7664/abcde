import { db } from "./users";

export async function counts(collegeId: string) {
  const rows = await db().$queryRaw<
    { key: string; playing: bigint; rooms: bigint }[]
  >`SELECT g.key,
      COUNT(DISTINCT m."userId") FILTER (WHERE r.status = 'IN_PROGRESS' AND m."leftAt" IS NULL) AS playing,
      COUNT(DISTINCT r.id) FILTER (WHERE r.status IN ('WAITING', 'IN_PROGRESS')) AS rooms
    FROM "Game" g
    LEFT JOIN "GameRoom" r ON r."gameId" = g.id AND r."collegeId" = ${collegeId}
    LEFT JOIN "RoomMember" m ON m."roomId" = r.id
    GROUP BY g.key`;
  return Object.fromEntries(
    rows.map((row) => [
      row.key,
      { playing: Number(row.playing), rooms: Number(row.rooms) },
    ]),
  );
}
