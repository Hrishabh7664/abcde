import { it } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient, type Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import {
  defaultDomain,
  currentAcademicYearStart,
} from "@guild/shared/src/auth";
import { issue } from "@guild/shared/src/session";
import { inTransaction } from "../src/server/repositories/users";
import { seedGames } from "../../../prisma/games";
import { seedBadges } from "../../../prisma/badges";
import * as service from "../src/server/services/competition";
import * as games from "../src/server/services/gaming";
import * as routes from "../src/server/competitionRoutes";
import * as matchRoutes from "../src/server/gamingRoutes";
import type { Account } from "../src/server/repositories/users";
import { input } from "@guild/shared/src/competition";
import { complete, createRoom } from "@guild/shared/src/gaming";
async function scenario(
  t: import("node:test").TestContext,
  work: (tx: Prisma.TransactionClient, users: Account[]) => Promise<void>,
) {
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  assert.equal(
    new URL(process.env.DATABASE_URL!).searchParams.get("schema"),
    "guild_test",
  );
  const rollback = Error("rollback");
  await assert.rejects(
    db.$transaction(
      (tx) =>
        inTransaction(tx, async () => {
          await seedGames(tx);
          await seedBadges(tx);
          const college = await tx.college.upsert({
            where: { emailDomain: defaultDomain },
            create: { emailDomain: defaultDomain, name: "Test" },
            update: {},
          });
          const users: Account[] = [];
          for (let i = 0; i < 10; i++)
            users.push(
              await tx.user.create({
                data: {
                  collegeId: college.id,
                  email:
                    "competition." +
                    randomUUID().replace(/[^a-z]/g, "") +
                    "x_it_" +
                    currentAcademicYearStart() +
                    "@" +
                    defaultDomain,
                  passwordHash: "disabled",
                  profile: {
                    create: {
                      fullName: "Competition Fixture " + i,
                      branch: "it",
                      admissionYear: currentAcademicYearStart(),
                      division: "A",
                    },
                  },
                  roles: {
                    create: [
                      { role: "STUDENT" },
                      ...(i === 0
                        ? [{ role: "MAINTAINER" as const }]
                        : i === 1
                          ? [{ role: "ADMIN" as const }]
                          : i === 9
                            ? [{ role: "MAINTAINER" as const }]
                            : []),
                    ],
                  },
                },
                include: { profile: true, roles: true },
              }),
            );
          await work(tx, users);
          throw rollback;
        }),
      { timeout: 60000 },
    ),
    (e) => e === rollback,
  );
}
function payload(
  users: Account[],
  scope: "COLLEGE" | "FRIEND_GROUP" = "COLLEGE",
) {
  return input.parse({
    gameKey: "chess",
    scope,
    participantIds: users.map((u) => u.id),
  });
}
async function load(tx: Prisma.TransactionClient, id: string) {
  return tx.competition.findUniqueOrThrow({
    where: { id },
    include: {
      bracket: {
        orderBy: [{ round: "asc" }, { slot: "asc" }],
        include: { match: true },
      },
      placements: true,
    },
  });
}
async function play(
  tx: Prisma.TransactionClient,
  matchId: string,
  players: Account[],
  winner?: string,
) {
  const match = await tx.match.findUniqueOrThrow({
    where: { id: matchId },
    include: { participants: true },
  });
  const player = players.find((p) => p.id === match.participants[0].userId)!;
  await games.start(player, match.roomId);
  const ids = match.participants.map((p) => p.userId);
  const body = complete.parse({
    matchId,
    ...(winner ? { winnerUserId: winner } : { draws: ids }),
    scores: Object.fromEntries(
      ids.map((id) => [id, winner ? Number(id === winner) : 0.5]),
    ),
    reason: winner ? "checkmate" : "draw",
  });
  const response = await games.complete(body);
  assert.equal(response.status, "COMPLETED");
  return body;
}
async function request(user: Account, path: string, body?: unknown) {
  const token = await issue(
    {
      sub: user.id,
      collegeId: user.collegeId,
      roles: user.roles.map((r) => r.role),
      ver: 0,
    },
    "access",
  );
  return new NextRequest("http://localhost/api/competitions" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie: "gu_at=" + token, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
it("competition bracket cases 2/3/4/5/8, private visibility and authorization", async (t) =>
  scenario(t, async (tx, users) => {
    const [host, admin, a, b, , , , , , other] = users;
    const ctx = { params: Promise.resolve({}) };
    assert.equal(
      (await routes.create(await request(a, "", payload([a, b])), ctx)).status,
      403,
    );
    assert.equal(
      (
        await routes.create(
          await request(host, "", payload([a, b], "FRIEND_GROUP")),
          ctx,
        )
      ).status,
      400,
    );
    for (const n of [2, 3, 4, 5, 8]) {
      const created = await service.createCompetition(
        host,
        payload(users.slice(2, 2 + n)),
      );
      const c = await load(tx, created.competitionId);
      assert.equal(
        c.bracket.length,
        n === 2 ? 1 : n === 3 ? 3 : n === 4 ? 4 : 8,
      );
      assert.equal(c.format, n === 3 ? "ROUND_ROBIN" : "SINGLE_ELIM");
      assert.equal(
        c.bracket.filter((m) => m.isThirdPlace).length,
        n >= 4 ? 1 : 0,
      );
      assert.equal(
        c.bracket.filter((m) => m.matchId).length,
        n === 2 ? 1 : n === 3 ? 3 : n === 4 ? 2 : n === 5 ? 2 : 4,
      );
      if (n === 5)
        assert.equal(
          c.bracket.filter((m) => m.round === 1 && m.winnerId && !m.matchId)
            .length,
          3,
        );
      if (n === 2) {
        const startCtx = { params: Promise.resolve({ id: c.id }) };
        assert.equal(
          (
            await routes.start(
              await request(a, "/" + c.id + "/start", {}),
              startCtx,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await routes.start(
              await request(other, "/" + c.id + "/start", {}),
              startCtx,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await routes.start(
              await request(admin, "/" + c.id + "/start", {}),
              startCtx,
            )
          ).status,
          200,
        );
      }
    }
    assert.equal(
      (await routes.create(await request(admin, "", payload([a, b])), ctx))
        .status,
      201,
    );
    assert.equal(
      (await routes.create(await request(host, "", payload([a, b])), ctx))
        .status,
      201,
    );
    const friend = [host.id, a.id].sort();
    await tx.friendship.create({
      data: { userAId: friend[0], userBId: friend[1] },
    });
    const friend2 = [host.id, b.id].sort();
    await tx.friendship.create({
      data: { userAId: friend2[0], userBId: friend2[1] },
    });
    const privateComp = await service.createCompetition(
      host,
      payload([a, b], "FRIEND_GROUP"),
    );
    await assert.rejects(service.detail(other, privateComp.competitionId));
    assert.equal(
      (await service.detail(a, privateComp.competitionId)).matches.length,
      1,
    );
  }));
it("competition semifinal advancement, third place, final and idempotent badge awards", async (t) =>
  scenario(t, async (tx, users) => {
    const [host, , a, b, c, d] = users;
    const created = await service.createCompetition(
      host,
      payload([a, b, c, d]),
    );
    await service.startCompetition(host, created.competitionId);
    let comp = await load(tx, created.competitionId);
    const semis = comp.bracket.filter((m) => m.round === 1);
    const first = await play(tx, semis[0].matchId!, users, b.id);
    comp = await load(tx, comp.id);
    assert.equal(
      comp.bracket.find((m) => m.round === 2 && !m.isThirdPlace)?.playerAId,
      b.id,
    );
    assert.equal(comp.bracket.find((m) => m.isThirdPlace)?.playerAId, a.id);
    assert.equal(comp.bracket.find((m) => m.isThirdPlace)?.matchId, null);
    const next = new NextRequest(
      "http://localhost/api/internal/matches/complete",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-service-token": process.env.INTERNAL_SERVICE_TOKEN!,
        },
        body: JSON.stringify(first),
      },
    );
    assert.equal(
      (await matchRoutes.complete(next, { params: Promise.resolve({}) }))
        .status,
      409,
    );
    assert.equal(await service.onCompetitionMatchComplete(first.matchId), null);
    await play(tx, semis[1].matchId!, users, c.id);
    comp = await load(tx, comp.id);
    const final = comp.bracket.find((m) => m.round === 2 && !m.isThirdPlace)!;
    const third = comp.bracket.find((m) => m.isThirdPlace)!;
    assert.deepEqual(
      [final.playerAId, final.playerBId, third.playerAId, third.playerBId],
      [b.id, c.id, a.id, d.id],
    );
    assert.ok(final.matchId && third.matchId);
    await play(tx, third.matchId!, users, a.id);
    await play(tx, final.matchId!, users, b.id);
    comp = await load(tx, comp.id);
    assert.equal(comp.status, "COMPLETED");
    assert.deepEqual(
      comp.placements.sort((a, b) => a.place - b.place).map((p) => p.userId),
      [b.id, c.id, a.id],
    );
    const badges = await tx.userBadge.findMany({
      where: { userId: { in: [a.id, b.id, c.id, d.id] } },
      include: { badge: true },
    });
    assert.deepEqual(badges.map((x) => x.badge.key).sort(), [
      "gaming_champion",
      "tournament_winner",
    ]);
    assert.ok(badges.every((x) => x.userId === b.id));
    assert.equal(
      await tx.auditLog.count({
        where: {
          action: "BADGE_AWARDED",
          targetId: { startsWith: b.id + ":" },
        },
      }),
      2,
    );
    assert.equal(
      await service.onCompetitionMatchComplete(final.matchId!),
      null,
    );
    assert.equal(
      await tx.match.count({ where: { competitionId: comp.id } }),
      4,
    );
    for (const p of [a, b]) {
      const [userAId, userBId] = [host.id, p.id].sort();
      await tx.friendship.create({ data: { userAId, userBId } });
    }
    const friend = await service.createCompetition(
      host,
      payload([a, b], "FRIEND_GROUP"),
    );
    await service.startCompetition(host, friend.competitionId);
    await play(tx, friend.matchIds[0], users, a.id);
    assert.equal(await tx.userBadge.count({ where: { userId: a.id } }), 0);
    assert.equal((await load(tx, friend.competitionId)).placements.length, 2);
  }));
it("competition draws: retry cap, round robin half wins, interrupted recovery, standalone draw", async (t) =>
  scenario(t, async (tx, users) => {
    const [host, , a, b, c] = users;
    const initial = await service.createCompetition(host, payload([a, b]));
    await service.startCompetition(host, initial.competitionId);
    let current = initial.matchIds[0];
    for (let i = 1; i <= 3; i++) {
      await play(tx, current, users);
      const comp = await load(tx, initial.competitionId),
        slot = comp.bracket[0];
      assert.equal(slot.drawCount, i);
      if (i < 3) {
        assert.notEqual(slot.matchId, current);
        assert.equal(slot.winnerId, null);
        assert.equal(comp.placements.length, 0);
        current = slot.matchId!;
      } else {
        assert.equal(comp.status, "COMPLETED");
        assert.equal(slot.winnerId, [a.id, b.id].sort()[0]);
        assert.equal(
          await tx.userBadge.count({
            where: {
              userId: slot.winnerId!,
              badge: { key: { in: ["tournament_winner", "gaming_champion"] } },
            },
          }),
          2,
        );
      }
    }
    const rr = await service.createCompetition(host, payload([a, b, c]));
    await service.startCompetition(host, rr.competitionId);
    for (const m of rr.matchIds) await play(tx, m, users);
    const standings = await load(tx, rr.competitionId);
    assert.equal(standings.status, "COMPLETED");
    assert.deepEqual(
      standings.placements
        .sort((a, b) => a.place - b.place)
        .map((p) => p.userId),
      [a.id, b.id, c.id].sort(),
    );
    const recovery = await service.createCompetition(host, payload([a, c]));
    await service.startCompetition(host, recovery.competitionId);
    const active = await tx.match.findUniqueOrThrow({
      where: { id: recovery.matchIds[0] },
    });
    await games.start(a, active.roomId);
    await games.recover();
    assert.equal(
      (await tx.match.findUniqueOrThrow({ where: { id: active.id } })).status,
      "ABANDONED",
    );
    let recovered = await load(tx, recovery.competitionId);
    assert.equal(recovered.bracket[0].drawCount, 1);
    assert.notEqual(recovered.bracket[0].matchId, active.id);
    await games.recover();
    recovered = await load(tx, recovery.competitionId);
    assert.equal(recovered.bracket[0].drawCount, 1);
    for (let count = 2; count <= 3; count++) {
      const next = await tx.match.findUniqueOrThrow({
        where: { id: recovered.bracket[0].matchId! },
      });
      await games.start(a, next.roomId);
      await games.recover();
      recovered = await load(tx, recovery.competitionId);
      assert.equal(recovered.bracket[0].drawCount, count);
    }
    assert.equal(recovered.status, "COMPLETED");
    assert.equal(recovered.bracket[0].winnerId, [a.id, c.id].sort()[0]);
    const room = await games.create(
      a,
      createRoom.parse({
        gameKey: "chess",
        visibility: "PRIVATE",
        capacity: 2,
      }),
    );
    await games.join(b, { code: room.code! });
    await games.ready(a, room.roomId, true);
    await games.ready(b, room.roomId, true);
    const standalone = await games.start(a, room.roomId);
    await games.complete(
      complete.parse({
        matchId: standalone.matchId,
        draws: [a.id, b.id],
        scores: { [a.id]: 0.5, [b.id]: 0.5 },
        reason: "draw",
      }),
    );
    assert.equal(
      (await tx.match.findUniqueOrThrow({ where: { id: standalone.matchId } }))
        .status,
      "COMPLETED",
    );
    assert.equal(await tx.match.count({ where: { roomId: room.roomId } }), 1);
  }));
it("competition base-write retry processes persisted result once, even with a conflicting retry payload", async (t) =>
  scenario(t, async (tx, users) => {
    const [host, , a, b] = users;
    const created = await service.createCompetition(host, payload([a, b]));
    await service.startCompetition(host, created.competitionId);
    const match = await tx.match.findUniqueOrThrow({
      where: { id: created.matchIds[0] },
    });
    await games.start(a, match.roomId);
    const result = complete.parse({
      matchId: match.id,
      winnerUserId: b.id,
      scores: { [a.id]: 0, [b.id]: 1 },
    });
    const repo = await import("../src/server/repositories/gaming");
    assert.equal(await repo.complete(result), "ok");
    assert.equal((await load(tx, created.competitionId)).status, "STARTED");
    const retry = complete.parse({
      matchId: match.id,
      winnerUserId: a.id,
      scores: { [a.id]: 1, [b.id]: 0 },
    });
    await games.complete(retry);
    const final = await load(tx, created.competitionId);
    assert.equal(final.status, "COMPLETED");
    assert.equal(final.bracket[0].winnerId, b.id);
    const stats = await tx.gameStat.findMany({
      where: { userId: { in: [a.id, b.id] } },
    });
    assert.ok(stats.every((s) => s.played === 1));
    assert.equal(stats.find((s) => s.userId === b.id)?.wins, 1);
    await assert.rejects(games.complete(result));
  }));
