import { Prisma } from "@prisma/client";
import { db, atomic, scopeFilter } from "./users";
import { badgeSelect, flairs, awardJobBadges } from "./profile";
export type Slot = {
  id: string;
  round: number;
  slot: number;
  isThirdPlace: boolean;
  playerAId: string | null;
  playerBId: string | null;
  winnerNextMatchId: string | null;
  winnerNextSlot: number | null;
  loserNextMatchId: string | null;
  loserNextSlot: number | null;
};
import type {
  Input,
  Query,
  Search,
  Changes,
} from "@guild/shared/src/competition";
const userSelect = {
  id: true,
  profile: true,
  ...badgeSelect,
} satisfies Prisma.UserSelect;
const slotInclude = {
  playerA: { select: userSelect },
  playerB: { select: userSelect },
  match: { include: { room: true, participants: true } },
} satisfies Prisma.CompetitionMatchInclude;
const include = {
  game: true,
  creator: { select: userSelect },
  bracket: {
    include: slotInclude,
    orderBy: [
      { round: "asc" as const },
      { slot: "asc" as const },
      { isThirdPlace: "asc" as const },
    ],
  },
  placements: {
    include: { user: { select: userSelect } },
    orderBy: { place: "asc" as const },
  },
} satisfies Prisma.CompetitionInclude;
type Comp = Prisma.CompetitionGetPayload<{ include: typeof include }>;
type Person = Prisma.UserGetPayload<{ select: typeof userSelect }>;
function person(u: Person | null) {
  return u
    ? {
        userId: u.id,
        name: u.profile?.fullName ?? "Student",
        avatarUrl: u.profile?.avatarUrl ?? null,
        badges: flairs(u),
      }
    : null;
}
function participants(c: Comp) {
  return [
    ...new Set(
      c.bracket
        .flatMap((m) => [m.playerAId, m.playerBId])
        .filter((id): id is string => !!id),
    ),
  ];
}
function summary(c: Comp) {
  return {
    id: c.id,
    gameKey: c.game.key,
    gameName: c.game.name,
    scope: c.scope,
    format: c.format,
    status: c.status,
    createdById: c.createdById,
    hostName: c.creator.profile?.fullName ?? "Student",
    createdAt: c.createdAt.toISOString(),
    participantCount: participants(c).length,
  };
}
export function dto(c: Comp, userId: string) {
  return {
    ...summary(c),
    matches: c.bracket.map((m) => ({
      competitionMatchId: m.id,
      round: m.round,
      slot: m.slot,
      isThirdPlace: m.isThirdPlace,
      playerA: person(m.playerA),
      playerB: person(m.playerB),
      matchId: m.matchId,
      matchStatus: m.resolvedAt
        ? "COMPLETED"
        : m.match?.status === "IN_PROGRESS"
          ? "PLAYING"
          : "WAITING",
      winnerId: m.winnerId,
      roomId:
        c.status !== "OPEN" &&
        (m.playerAId === userId || m.playerBId === userId)
          ? (m.match?.roomId ?? null)
          : null,
      drawCount: m.drawCount,
      scoreA:
        m.match?.participants.find((p) => p.userId === m.playerAId)?.score ??
        null,
      scoreB:
        m.match?.participants.find((p) => p.userId === m.playerBId)?.score ??
        null,
      winnerNextMatchId: m.winnerNextMatchId,
      loserNextMatchId: m.loserNextMatchId,
    })),
    placements: c.placements.map((p) => ({
      userId: p.userId,
      place: p.place,
      player: person(p.user),
    })),
  };
}
export function find(collegeId: string, id: string) {
  return db().competition.findFirst({
    where: { id, ...scopeFilter(collegeId) },
    include,
  });
}
export function visible(c: Comp, userId: string) {
  return (
    c.scope === "COLLEGE" ||
    c.createdById === userId ||
    participants(c).includes(userId)
  );
}
export async function list(collegeId: string, userId: string, q: Query) {
  const mine = {
    OR: [
      { createdById: userId },
      {
        bracket: {
          some: { OR: [{ playerAId: userId }, { playerBId: userId }] },
        },
      },
    ],
  };
  const visibility =
    q.tab === "mine"
      ? mine
      : q.tab === "open"
        ? { scope: "COLLEGE" as const, status: "OPEN" as const }
        : { OR: [{ scope: "COLLEGE" as const }, mine] };
  const rows = await db().competition.findMany({
    where: {
      ...scopeFilter(collegeId),
      AND: [
        visibility,
        ...(q.status ? [{ status: q.status }] : []),
        ...(q.tab === "completed" ? [{ status: "COMPLETED" as const }] : []),
        ...(q.cursor ? [{ id: { gt: q.cursor } }] : []),
      ],
    },
    include,
    orderBy: { id: "asc" },
    take: q.limit + 1,
  });
  return {
    data: rows.slice(0, q.limit).map(summary),
    nextCursor: rows.length > q.limit ? rows[q.limit - 1].id : null,
  };
}
export function eligible(collegeId: string, ids: string[]) {
  return db().user.findMany({
    where: {
      ...scopeFilter(collegeId),
      id: { in: ids },
      roles: { some: { role: "STUDENT" } },
    },
    select: { id: true },
  });
}
export async function search(collegeId: string, query: Search, ids?: string[]) {
  const q = query.q.trim();
  const rows = await db().user.findMany({
    where: {
      ...scopeFilter(collegeId),
      roles: { some: { role: "STUDENT" } },
      ...(ids ? { id: { in: ids } } : {}),
      ...(q
        ? {
            OR: [
              { profile: { fullName: { contains: q, mode: "insensitive" } } },
              ...(!q.includes("@")
                ? [{ email: { startsWith: q, mode: "insensitive" as const } }]
                : []),
            ],
          }
        : {}),
    },
    select: userSelect,
    orderBy: { id: "asc" },
    take: 50,
  });
  return rows.map(person);
}
export async function lock(id: string) {
  await db().$queryRaw`SELECT id FROM "Competition" WHERE id=${id} FOR UPDATE`;
}
async function fresh(
  c: { id: string; collegeId: string; gameId: string; createdById: string },
  m: {
    id: string;
    playerAId: string | null;
    playerBId: string | null;
    drawCount: number;
  },
) {
  if (!m.playerAId || !m.playerBId) throw Error("Expected two players");
  const ids =
    m.drawCount % 2 ? [m.playerBId, m.playerAId] : [m.playerAId, m.playerBId];
  const room = await db().gameRoom.create({
    data: {
      collegeId: c.collegeId,
      gameId: c.gameId,
      hostId: c.createdById,
      visibility: "PRIVATE",
      capacity: 2,
      settings: {},
      autoStart: true,
      isCompetitionMatch: true,
      members: {
        create: ids.map((userId, i) => ({
          userId,
          ready: true,
          team: i ? "b" : "w",
        })),
      },
    },
  });
  const match = await db().match.create({
    data: {
      roomId: room.id,
      gameId: c.gameId,
      competitionId: c.id,
      status: "WAITING",
      participants: {
        create: ids.map((userId, i) => ({
          userId,
          team: i ? "b" : "w",
          stats: {},
        })),
      },
    },
  });
  await db().competitionMatch.update({
    where: { id: m.id },
    data: { matchId: match.id },
  });
  return match.id;
}
async function fill(
  c: { id: string; collegeId: string; gameId: string; createdById: string },
  id: string | null,
  slot: number | null,
  userId: string,
) {
  if (!id || !slot) return;
  const m = await db().competitionMatch.update({
    where: { id },
    data: slot === 1 ? { playerAId: userId } : { playerBId: userId },
  });
  if (m.playerAId && m.playerBId && !m.matchId && !m.resolvedAt)
    await fresh(c, m);
}
export async function create(
  collegeId: string,
  creatorId: string,
  gameId: string,
  input: Input,
  format: "SINGLE_ELIM" | "ROUND_ROBIN",
  slots: Slot[],
) {
  return atomic(async () => {
    const c = await db().competition.create({
      data: {
        collegeId,
        gameId,
        createdById: creatorId,
        scope: input.scope,
        format,
      },
    });
    await db().competitionMatch.createMany({
      data: slots.map((m) => ({
        ...m,
        competitionId: c.id,
        winnerNextMatchId: null,
        loserNextMatchId: null,
      })),
    });
    for (const m of slots)
      await db().competitionMatch.update({
        where: { id: m.id },
        data: {
          winnerNextMatchId: m.winnerNextMatchId,
          loserNextMatchId: m.loserNextMatchId,
        },
      });
    for (const m of slots.filter((s) => s.round === 1 && !s.isThirdPlace)) {
      if (m.playerAId && m.playerBId) await fresh(c, { ...m, drawCount: 0 });
      else if (m.playerAId) {
        await db().competitionMatch.update({
          where: { id: m.id },
          data: { winnerId: m.playerAId, resolvedAt: new Date() },
        });
        await fill(c, m.winnerNextMatchId, m.winnerNextSlot, m.playerAId);
      }
    }
    const matches = await db().competitionMatch.findMany({
      where: { competitionId: c.id, matchId: { not: null } },
      select: { matchId: true },
    });
    return { competitionId: c.id, matchIds: matches.map((m) => m.matchId!) };
  });
}
export async function start(id: string) {
  await db().competition.update({ where: { id }, data: { status: "STARTED" } });
  const matches = await db().competitionMatch.findMany({
    where: { competitionId: id, matchId: { not: null } },
    select: { matchId: true },
  });
  return { started: true as const, matchIds: matches.map((x) => x.matchId!) };
}
async function awards(c: Comp, winner: string) {
  if (c.scope !== "COLLEGE") return;
  const badges = await db().badge.findMany({
    where: { key: { in: ["tournament_winner", "gaming_champion"] } },
  });
  if (badges.length !== 2) throw Error("Competition badges missing");
  await awardJobBadges(
    c.collegeId,
    "SYSTEM",
    badges.map((b) => ({
      userId: winner,
      badgeId: b.id,
      periodKey: "",
      source: "JOB",
    })),
    "competition",
  );
}
async function finish(c: Comp) {
  if (c.bracket.some((m) => !m.resolvedAt)) return false;
  let ids: string[];
  if (c.format === "ROUND_ROBIN") {
    const wins = new Map(participants(c).map((id) => [id, 0]));
    for (const m of c.bracket) {
      if (m.winnerId) wins.set(m.winnerId, wins.get(m.winnerId)! + 1);
      else
        for (const id of [m.playerAId!, m.playerBId!])
          wins.set(id, wins.get(id)! + 0.5);
    }
    ids = [...wins]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map((x) => x[0]);
  } else {
    const final = c.bracket.filter((m) => !m.isThirdPlace).at(-1)!;
    ids = [
      final.winnerId!,
      final.playerAId === final.winnerId ? final.playerBId! : final.playerAId!,
    ];
    const third = c.bracket.find((m) => m.isThirdPlace);
    if (third?.winnerId) ids.push(third.winnerId);
  }
  for (const [i, userId] of ids.entries())
    await db().competitionPlacement.upsert({
      where: { competitionId_userId: { competitionId: c.id, userId } },
      create: { competitionId: c.id, userId, place: i + 1 },
      update: { place: i + 1 },
    });
  await awards(c, ids[0]);
  await db().competition.update({
    where: { id: c.id },
    data: { status: "COMPLETED" },
  });
  return true;
}
export async function process(matchId: string): Promise<Changes | null> {
  return atomic(async () => {
    const initial = await db().match.findUnique({
      where: { id: matchId },
      select: { competitionId: true },
    });
    if (!initial?.competitionId) return null;
    await lock(initial.competitionId);
    const match = await db().match.findUniqueOrThrow({
      where: { id: matchId },
    });
    if (
      match.competitionProcessedAt ||
      !["COMPLETED", "ABANDONED"].includes(match.status)
    )
      return null;
    const c = await db().competition.findUniqueOrThrow({
      where: { id: initial.competitionId },
      include,
    });
    const m = c.bracket.find((r) => r.matchId === matchId);
    if (!m || m.resolvedAt) throw Error("Competition match link missing");
    const before = new Set(c.bracket.map((r) => r.matchId));
    let winner = match.winnerUserId;
    if (
      match.status === "ABANDONED" ||
      (!winner && c.format === "SINGLE_ELIM")
    ) {
      const updated = await db().competitionMatch.update({
        where: { id: m.id },
        data: { drawCount: { increment: 1 } },
      });
      if (updated.drawCount < 3) await fresh(c, updated);
      else winner = [m.playerAId!, m.playerBId!].sort()[0];
    }
    if (
      winner ||
      (!winner && c.format === "ROUND_ROBIN" && match.status === "COMPLETED")
    ) {
      await db().competitionMatch.update({
        where: { id: m.id },
        data: { winnerId: winner, resolvedAt: new Date() },
      });
      if (winner) {
        const loser = m.playerAId === winner ? m.playerBId! : m.playerAId!;
        await fill(c, m.winnerNextMatchId, m.winnerNextSlot, winner);
        await fill(c, m.loserNextMatchId, m.loserNextSlot, loser);
      }
    }
    await db().match.update({
      where: { id: matchId },
      data: { competitionProcessedAt: new Date() },
    });
    const next = await db().competition.findUniqueOrThrow({
      where: { id: c.id },
      include,
    });
    const completed = await finish(next);
    const matchReady = next.bracket
      .filter((r) => r.matchId && !before.has(r.matchId))
      .flatMap((r) =>
        [
          [r.playerA!, r.playerB!],
          [r.playerB!, r.playerA!],
        ].map(([p, o]) => ({
          userId: p.id,
          competitionId: c.id,
          gameKey: c.game.key as Changes["matchReady"][number]["gameKey"],
          matchId: r.matchId!,
          roomId: r.match!.roomId,
          opponentId: o.id,
          opponentName: o.profile?.fullName ?? "Student",
        })),
      );
    return {
      competitionId: c.id,
      matchReady,
      completed,
      recipients: [...new Set([c.createdById, ...participants(next)])],
    };
  });
}
export function terminalWork() {
  return db().match.findMany({
    where: {
      competitionId: { not: null },
      competitionProcessedAt: null,
      status: { in: ["COMPLETED", "ABANDONED"] },
    },
    select: {
      id: true,
      status: true,
      competitionId: true,
      endedAt: true,
      competitionMatch: { select: { drawCount: true } },
    },
  });
}
