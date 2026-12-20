import { randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type {
  CreateRoom,
  RoomsQuery,
  MatchesQuery,
  Complete,
} from "@guild/shared/src/gaming";
import { atomic, db } from "./users";
import { badgeSelect, flairs } from "./profile";
const memberInclude = {
  user: { select: { profile: true, ...badgeSelect } },
} as const;
const include = {
  game: true,
  host: { select: { profile: true } },
  members: {
    where: { leftAt: null },
    orderBy: [{ joinedAt: "asc" as const }, { userId: "asc" as const }],
    include: memberInclude,
  },
  matches: {
    orderBy: { startedAt: "desc" as const },
    take: 1,
    select: {
      id: true,
      status: true,
      winnerUserId: true,
      reason: true,
      competitionId: true,
      competition: { select: { status: true } },
      competitionMatch: { select: { round: true, slot: true } },
      participants: { select: { userId: true, result: true, score: true } },
    },
  },
} satisfies Prisma.GameRoomInclude;
export type RoomRow = Prisma.GameRoomGetPayload<{ include: typeof include }>;
export function dto(row: RoomRow, viewerId?: string) {
  const members = row.members.map((m) => ({
    userId: m.userId,
    name: m.user.profile?.fullName ?? "Student",
    avatarUrl: m.user.profile?.avatarUrl ?? null,
    badges: flairs(m.user),
    ready: m.ready,
    joinedAt: m.joinedAt.toISOString(),
  }));
  return {
    id: row.id,
    gameId: row.gameId,
    gameKey: row.game.key,
    gameName: row.game.name,
    hostId: row.hostId,
    hostName: row.host.profile?.fullName ?? "Student",
    visibility: row.visibility,
    capacity: row.capacity,
    status: row.status,
    code:
      row.visibility === "PRIVATE" && members.some((m) => m.userId === viewerId)
        ? row.code
        : null,
    settings: row.settings,
    createdAt: row.createdAt.toISOString(),
    members,
    playerCount: members.length,
    matchId: row.matches[0]?.id ?? null,
    autoStart: row.autoStart,
    isCompetitionMatch: row.isCompetitionMatch,
    competitionId: row.matches[0]?.competitionId ?? null,
    competitionRound: row.matches[0]?.competitionMatch?.round ?? null,
    competitionSlot: row.matches[0]?.competitionMatch?.slot ?? null,
    competitionStatus: row.matches[0]?.competition?.status ?? null,
    interrupted:
      row.status === "CLOSED" && row.matches[0]?.status === "IN_PROGRESS",
    outcome:
      row.matches[0] &&
      (row.matches[0].status === "COMPLETED" ||
        row.matches[0].status === "ABANDONED")
        ? {
            status: row.matches[0].status,
            winnerUserId: row.matches[0].winnerUserId,
            reason: row.matches[0].reason,
            participants: row.matches[0].participants,
          }
        : null,
  };
}
export function find(collegeId: string, id: string) {
  return db().gameRoom.findFirst({ where: { id, collegeId }, include });
}
export function findCode(collegeId: string, code: string) {
  return db().gameRoom.findFirst({
    where: {
      collegeId,
      code,
      visibility: "PRIVATE",
      status: { in: ["WAITING", "IN_PROGRESS"] },
    },
    include,
  });
}
export async function lock(collegeId: string, id: string) {
  await db()
    .$queryRaw`SELECT id FROM "GameRoom" WHERE id=${id} AND "collegeId"=${collegeId} FOR UPDATE`;
  return find(collegeId, id);
}
export async function lockCollege(collegeId: string) {
  await db()
    .$queryRaw`SELECT id FROM "College" WHERE id=${collegeId} FOR UPDATE`;
}
export const game = (key: string) => db().game.findUnique({ where: { key } });
export async function create(
  collegeId: string,
  userId: string,
  gameId: string,
  input: CreateRoom,
) {
  const id = randomUUID();
  for (let i = 0; i < 12; i++) {
    const code =
      input.visibility === "PRIVATE"
        ? Array.from(
            randomBytes(6),
            (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
          ).join("")
        : null;
    const created = await db().gameRoom.createMany({
      data: [
        {
          id,
          collegeId,
          gameId,
          hostId: userId,
          code,
          visibility: input.visibility,
          capacity: input.capacity,
          settings: input.settings ?? {},
        },
      ],
      skipDuplicates: true,
    });
    if (created.count) {
      await db().roomMember.create({ data: { roomId: id, userId } });
      return find(collegeId, id);
    }
  }
  return null;
}
export async function list(collegeId: string, q: RoomsQuery) {
  const ids = await db().$queryRaw<
    { id: string }[]
  >`SELECT r.id FROM "GameRoom" r JOIN "Game" g ON g.id=r."gameId" WHERE r."collegeId"=${collegeId} AND r.visibility='PUBLIC' AND (r.status='IN_PROGRESS' OR (r.status='WAITING' AND (SELECT count(*) FROM "RoomMember" m WHERE m."roomId"=r.id AND m."leftAt" IS NULL)<r.capacity)) AND (${q.gameKey ?? null}::text IS NULL OR g.key=${q.gameKey ?? null}) AND (${q.cursor ?? null}::text IS NULL OR r.id>${q.cursor ?? null}) ORDER BY r.id LIMIT ${q.limit + 1}`;
  const rows = await db().gameRoom.findMany({
    where: { collegeId, id: { in: ids.map((r) => r.id) } },
    orderBy: { id: "asc" },
    include,
  });
  return rows;
}
export function waiting(collegeId: string, gameId: string) {
  return db().gameRoom.findMany({
    where: { collegeId, gameId, status: "WAITING", visibility: "PUBLIC" },
    include,
    orderBy: { createdAt: "asc" },
  });
}
export async function join(roomId: string, userId: string) {
  await db().roomMember.upsert({
    where: { roomId_userId: { roomId, userId } },
    create: { roomId, userId },
    update: { leftAt: null, ready: false, joinedAt: new Date() },
  });
}
export async function ready(roomId: string, userId: string, ready: boolean) {
  await db().roomMember.update({
    where: { roomId_userId: { roomId, userId } },
    data: { ready },
  });
}
export async function leave(row: RoomRow, userId: string) {
  await db().roomMember.updateMany({
    where: { roomId: row.id, userId, leftAt: null },
    data: { leftAt: new Date(), ready: false },
  });
  const remaining = row.members.filter((m) => m.userId !== userId);
  if (!remaining.length)
    await db().gameRoom.update({
      where: { id: row.id },
      data: { status: "CLOSED" },
    });
  else if (row.hostId === userId)
    await db().gameRoom.update({
      where: { id: row.id },
      data: { hostId: remaining[0].userId },
    });
}
export async function start(row: RoomRow) {
  if (row.isCompetitionMatch) {
    const scheduled = row.matches[0];
    if (
      !scheduled ||
      scheduled.status !== "WAITING" ||
      scheduled.competition?.status !== "STARTED"
    )
      throw Error("Competition match unavailable");
    const match = await db().match.update({
      where: { id: scheduled.id },
      data: { status: "IN_PROGRESS", startedAt: new Date() },
      include: { participants: true },
    });
    await db().gameRoom.update({
      where: { id: row.id },
      data: { status: "IN_PROGRESS" },
    });
    return {
      matchId: match.id,
      players: [...match.participants]
        .sort((a, b) => (a.team === "w" ? -1 : b.team === "w" ? 1 : 0))
        .map((p) => ({ userId: p.userId })),
    };
  }
  const members = [...row.members].sort(
    (a, b) =>
      Number(b.userId === row.hostId) - Number(a.userId === row.hostId) ||
      a.joinedAt.getTime() - b.joinedAt.getTime() ||
      a.userId.localeCompare(b.userId),
  );
  const match = await db().match.create({
    data: {
      roomId: row.id,
      gameId: row.gameId,
      participants: {
        create: members.map((m, i) => ({
          userId: m.userId,
          team: i === 0 ? "w" : "b",
          stats: {},
        })),
      },
    },
  });
  await db().gameRoom.update({
    where: { id: row.id },
    data: { status: "IN_PROGRESS" },
  });
  return {
    matchId: match.id,
    players: members.map((m) => ({ userId: m.userId })),
  };
}
export async function offlineRoom(id: string, userId: string) {
  return db().gameRoom.findFirst({
    where: { id, members: { some: { userId, leftAt: null } } },
    include,
  });
}
export async function games(collegeId: string) {
  const items = await db().game.findMany();
  const counts = await db().roomMember.groupBy({
    by: ["roomId"],
    where: {
      leftAt: null,
      room: {
        collegeId,
        OR: [
          { status: "IN_PROGRESS" },
          { status: "WAITING", isCompetitionMatch: false },
        ],
      },
    },
    _count: true,
  });
  const active = await db().gameRoom.findMany({
    where: { collegeId, id: { in: counts.map((c) => c.roomId) } },
    select: { id: true, gameId: true },
  });
  return items.map((g) => ({
    ...g,
    activePlayerCount: counts
      .filter((c) => active.some((r) => r.id === c.roomId && r.gameId === g.id))
      .reduce((sum, c) => sum + c._count, 0),
  }));
}
export async function history(
  collegeId: string,
  userId: string,
  q: MatchesQuery,
) {
  const where = {
    userId,
    match: {
      room: { collegeId },
      status: {
        in: ["COMPLETED", "ABANDONED"] as ("COMPLETED" | "ABANDONED")[],
      },
      ...(q.gameId ? { gameId: q.gameId } : {}),
    },
  };
  if (
    q.cursor &&
    !(await db().matchParticipant.findFirst({
      where: { ...where, matchId: q.cursor },
    }))
  )
    return [];
  return db().matchParticipant.findMany({
    where,
    orderBy: [{ match: { startedAt: "desc" } }, { matchId: "desc" }],
    take: q.limit + 1,
    ...(q.cursor
      ? { cursor: { matchId_userId: { matchId: q.cursor, userId } }, skip: 1 }
      : {}),
    include: {
      match: {
        include: { game: true, participants: { include: memberInclude } },
      },
    },
  });
}
export async function playing(collegeId: string, friends: string[]) {
  const rows = await db().roomMember.findMany({
    where: {
      leftAt: null,
      userId: { in: friends },
      room: { collegeId, status: "IN_PROGRESS" },
    },
    include: {
      user: { select: { profile: true } },
      room: { include: { game: true } },
    },
  });
  return rows.map((r) => ({
    userId: r.userId,
    name: r.user.profile?.fullName ?? "Student",
    gameName: r.room.game.name,
    ...(r.room.visibility === "PUBLIC" ? { roomId: r.roomId } : {}),
  }));
}
export function complete(input: Complete) {
  return atomic(async () => {
    const locked = await db().$queryRaw<
      { id: string }[]
    >`SELECT id FROM "Match" WHERE id=${input.matchId} FOR UPDATE`;
    if (!locked.length) return "missing";
    const match = await db().match.findUniqueOrThrow({
      where: { id: input.matchId },
      include: { participants: true, room: true, game: true },
    });
    if (match.status !== "IN_PROGRESS" || match.room.status !== "IN_PROGRESS")
      return "conflict";
    const ids = match.participants.map((p) => p.userId).sort(),
      keys = Object.keys(input.scores).sort(),
      draws = input.draws ?? [];
    if (
      ids.length !== keys.length ||
      ids.some((id, i) => id !== keys[i]) ||
      draws.some((id) => !ids.includes(id)) ||
      new Set(draws).size !== draws.length ||
      (input.winnerUserId
        ? !ids.includes(input.winnerUserId) || draws.length > 0
        : draws.length !== ids.length) ||
      input.winnerTeam !== undefined ||
      Object.keys(input.stats ?? {}).some((id) => !ids.includes(id))
    )
      return "invalid";
    if (
      match.game.key === "chess" &&
      ids.some(
        (id) =>
          input.scores[id] !==
          (draws.includes(id) ? 0.5 : id === input.winnerUserId ? 1 : 0),
      )
    )
      return "invalid";
    await db()
      .$queryRaw`SELECT id FROM "User" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
    const endedAt = new Date();
    await db().match.update({
      where: { id: match.id },
      data: {
        status: "COMPLETED",
        winnerUserId: input.winnerUserId ?? null,
        endedAt,
        reason: input.reason ?? null,
      },
    });
    for (const userId of ids) {
      const result = draws.includes(userId)
        ? "DRAW"
        : userId === input.winnerUserId
          ? "WIN"
          : "LOSE";
      const score = Math.floor(input.scores[userId]);
      const key = { userId, gameId: match.gameId };
      const stats = await db().gameStat.findUnique({
        where: { userId_gameId: key },
      });
      const increments = {
        wins: Number(result === "WIN"),
        losses: Number(result === "LOSE"),
        draws: Number(result === "DRAW"),
      };
      await db().matchParticipant.update({
        where: { matchId_userId: { matchId: match.id, userId } },
        data: {
          result,
          score,
          stats: (input.stats?.[userId] ?? {}) as Prisma.InputJsonValue,
        },
      });
      await db().gameStat.upsert({
        where: { userId_gameId: key },
        create: { ...key, played: 1, ...increments, highScore: score },
        update: {
          played: { increment: 1 },
          wins: { increment: increments.wins },
          losses: { increment: increments.losses },
          draws: { increment: increments.draws },
          highScore: Math.max(stats?.highScore ?? 0, score),
        },
      });
    }
    await db().gameRoom.update({
      where: { id: match.roomId },
      data: { status: "CLOSED" },
    });
    return "ok";
  });
}
export async function abandonCompetition(matchId: string) {
  return atomic(async () => {
    await db().$queryRaw`SELECT id FROM "Match" WHERE id=${matchId} FOR UPDATE`;
    const m = await db().match.findUnique({ where: { id: matchId } });
    if (!m?.competitionId) return false;
    if (m.status === "ABANDONED") return true;
    if (m.status !== "IN_PROGRESS") return false;
    await db().match.update({
      where: { id: m.id },
      data: { status: "ABANDONED", endedAt: new Date(), reason: "abandoned" },
    });
    await db().gameRoom.update({
      where: { id: m.roomId },
      data: { status: "CLOSED" },
    });
    return true;
  });
}
export async function recover() {
  const pending = await db().match.findMany({
    where: { status: "IN_PROGRESS", room: { status: "IN_PROGRESS" } },
    select: { id: true, roomId: true, competitionId: true },
  });
  for (const m of pending) {
    if (m.competitionId) await abandonCompetition(m.id);
    else
      await db().gameRoom.updateMany({
        where: { id: m.roomId, status: "IN_PROGRESS" },
        data: { status: "CLOSED" },
      });
  }
}
export async function completionPending(matchId: string) {
  return !!(await db().match.findFirst({
    where: {
      id: matchId,
      competitionId: { not: null },
      competitionProcessedAt: null,
      status: "COMPLETED",
    },
    select: { id: true },
  }));
}
