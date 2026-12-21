import { it } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import {
  defaultDomain,
  currentAcademicYearStart,
} from "@guild/shared/src/auth";
import { inTransaction } from "../src/server/repositories/users";
import { issue } from "@guild/shared/src/session";
import { seedGames } from "../../../prisma/games";
import * as routes from "../src/server/gamingRoutes";
import * as service from "../src/server/services/gaming";
import { listAcceptedFriends } from "../src/server/services/friends";
import { createRoom, roomsQuery } from "@guild/shared/src/gaming";
it("gaming: private admission, readiness, host start and atomic authenticated completion", async (t) => {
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
          const college = await tx.college.upsert({
            where: { emailDomain: defaultDomain },
            create: { emailDomain: defaultDomain, name: "Test" },
            update: {},
          });
          async function student() {
            const user = await tx.user.create({
              data: {
                collegeId: college.id,
                email:
                  "test." +
                  randomUUID().replace(/[^a-z]/g, "") +
                  "x_it_" +
                  currentAcademicYearStart() +
                  "@" +
                  defaultDomain,
                passwordHash: "disabled",
                profile: {
                  create: {
                    fullName: "Chess Fixture",
                    branch: "it",
                    admissionYear: currentAcademicYearStart(),
                    division: "A",
                  },
                },
                roles: { create: { role: "STUDENT" } },
              },
              include: { profile: true, roles: true },
            });
            return {
              user,
              token: await issue(
                {
                  sub: user.id,
                  collegeId: college.id,
                  roles: ["STUDENT"],
                  ver: 0,
                },
                "access",
              ),
            };
          }
          const a = await student(),
            b = await student(),
            c = await student();
          const input = createRoom.parse({
            gameKey: "chess",
            visibility: "PRIVATE",
            capacity: 2,
          });
          function authenticated(token: string, path: string, body?: unknown) {
            return new NextRequest("http://localhost/api/gaming/" + path, {
              method: body === undefined ? "GET" : "POST",
              headers: {
                cookie: "gu_at=" + token,
                "content-type": "application/json",
              },
              ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
          }
          const context = { params: Promise.resolve({}) };
          for (const [key, maxPlayers] of [
            ["chess", 2],
            ["2d_tanks", 10],
            ["slither", 40],
            ["paperio", 40],
            ["minimilitia", 0],
          ] as const) {
            const seeded = await tx.game.findUniqueOrThrow({ where: { key } });
            assert.equal(seeded.maxPlayers, maxPlayers);
          }
          assert.equal(
            (
              await routes.lobbyStats(
                new NextRequest("http://localhost/api/gaming/lobby-stats"),
                context,
              )
            ).status,
            401,
          );
          const statsBefore = await routes.lobbyStats(
            authenticated(a.token, "lobby-stats"),
            context,
          );
          assert.equal(statsBefore.status, 200);
          const initialStats = await statsBefore.json();
          assert.deepEqual(Object.keys(initialStats.games).sort(), [
            "2d_tanks",
            "chess",
            "minimilitia",
            "paperio",
            "slither",
          ]);
          assert.ok(
            initialStats.onlineUsers === null ||
              typeof initialStats.onlineUsers === "number",
          );
          for (const [gameKey, capacity] of [
            ["chess", 2],
            ["2d_tanks", 10],
            ["slither", 40],
            ["paperio", 40],
            ["minimilitia", 0],
          ] as const) {
            const created = await routes.create(
              authenticated(a.token, "rooms", {
                gameKey,
                visibility: "PUBLIC",
                capacity,
              }),
              context,
            );
            assert.equal(created.status, 201, gameKey);
            const futureRoom = await created.json();
            if (gameKey === "chess") {
              await tx.gameRoom.update({
                where: { id: futureRoom.roomId },
                data: { status: "CLOSED" },
              });
            } else {
              await assert.rejects(
                service.join(b.user, { roomId: futureRoom.roomId }),
              );
              await assert.rejects(service.start(a.user, futureRoom.roomId));
            }
          }
          for (const [gameKey, capacity] of [
            ["chess", 1],
            ["chess", 3],
            ["2d_tanks", 1],
            ["2d_tanks", 11],
            ["slither", 1],
            ["slither", 41],
            ["paperio", 1],
            ["paperio", 41],
            ["minimilitia", 1],
          ] as const) {
            const invalidCapacity = await routes.create(
              authenticated(a.token, "rooms", {
                gameKey,
                visibility: "PUBLIC",
                capacity,
              }),
              context,
            );
            assert.equal(
              invalidCapacity.status,
              400,
              `${gameKey}: ${capacity}`,
            );
            assert.ok(
              (await invalidCapacity.json()).error.fieldErrors.capacity,
            );
          }
          const response = await routes.create(
            authenticated(a.token, "rooms", input),
            context,
          );
          assert.equal(response.status, 201);
          const room = await response.json();
          const waitingStats = await (
            await routes.lobbyStats(
              authenticated(a.token, "lobby-stats"),
              context,
            )
          ).json();
          assert.equal(
            waitingStats.games.chess.rooms,
            initialStats.games.chess.rooms + 1,
          );
          assert.equal(
            waitingStats.games.chess.playing,
            initialStats.games.chess.playing,
          );
          const durable = await tx.gameRoom.findUniqueOrThrow({
            where: { id: room.roomId },
            include: { members: true },
          });
          assert.equal(durable.hostId, a.user.id);
          assert.equal(durable.members[0].userId, a.user.id);
          const outsiderCollege = await tx.college.create({
            data: {
              name: "Other college",
              emailDomain: randomUUID() + ".invalid",
            },
          });
          const outsider = { ...c.user, collegeId: outsiderCollege.id };
          await assert.rejects(service.detail(outsider, room.roomId));
          await assert.rejects(service.join(outsider, { code: room.code }));
          assert.match(room.code!, /^[A-Z0-9]{6}$/);
          assert.ok(
            !(await service.list(a.user, roomsQuery.parse({}))).data.some(
              (r) => r.id === room.roomId,
            ),
          );
          await assert.rejects(service.join(b.user, { roomId: room.roomId }));
          await service.join(b.user, { code: room.code! });
          await assert.rejects(service.join(c.user, { code: room.code! }));
          await assert.rejects(service.start(a.user, room.roomId));
          await service.ready(a.user, room.roomId, true);
          await service.ready(b.user, room.roomId, true);
          await assert.rejects(service.start(b.user, room.roomId));
          const started = await service.start(a.user, room.roomId);
          const playingStats = await (
            await routes.lobbyStats(
              authenticated(a.token, "lobby-stats"),
              context,
            )
          ).json();
          assert.equal(
            playingStats.games.chess.rooms,
            initialStats.games.chess.rooms + 1,
          );
          assert.equal(
            playingStats.games.chess.playing,
            initialStats.games.chess.playing + 2,
          );
          const [userAId, userBId] = [a.user.id, b.user.id].sort();
          await tx.friendship.create({ data: { userAId, userBId } });
          assert.deepEqual(await listAcceptedFriends(a.user.id), [b.user.id]);
          assert.deepEqual(await listAcceptedFriends(b.user.id), [a.user.id]);
          assert.equal((await service.presence(a.user))[0].userId, b.user.id);
          assert.equal((await service.presence(a.user))[0].roomId, undefined);
          const payload = {
            matchId: started.matchId,
            winnerUserId: b.user.id,
            scores: { [a.user.id]: 0, [b.user.id]: 1 },
            reason: "checkmate",
          };
          function req(body: unknown, token?: string) {
            return new NextRequest(
              "http://localhost/api/internal/matches/complete",
              {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  ...(token ? { "x-service-token": token } : {}),
                },
                body: JSON.stringify(body),
              },
            );
          }
          const ctx = { params: Promise.resolve({}) };
          assert.equal((await routes.complete(req(payload), ctx)).status, 403);
          assert.equal(
            (await routes.complete(req(payload, "wrong"), ctx)).status,
            403,
          );
          const secret = process.env.INTERNAL_SERVICE_TOKEN!;
          assert.equal(
            (
              await routes.complete(
                req({ ...payload, matchId: randomUUID() }, secret),
                ctx,
              )
            ).status,
            404,
          );
          assert.equal(
            (
              await routes.complete(
                req(
                  { ...payload, scores: { [a.user.id]: 1, [b.user.id]: 1 } },
                  secret,
                ),
                ctx,
              )
            ).status,
            400,
          );
          assert.equal(
            await tx.gameStat.count({
              where: { userId: { in: [a.user.id, b.user.id] } },
            }),
            0,
          );
          assert.equal(
            (await routes.complete(req(payload, secret), ctx)).status,
            200,
          );
          assert.equal(
            (await routes.complete(req(payload, secret), ctx)).status,
            409,
          );
          const match = await tx.match.findUniqueOrThrow({
            where: { id: started.matchId },
            include: { participants: true, room: true },
          });
          assert.equal(match.status, "COMPLETED");
          assert.equal(match.winnerUserId, b.user.id);
          assert.equal(match.room.status, "CLOSED");
          const closedStats = await (
            await routes.lobbyStats(
              authenticated(a.token, "lobby-stats"),
              context,
            )
          ).json();
          assert.equal(
            closedStats.games.chess.rooms,
            initialStats.games.chess.rooms,
          );
          assert.equal(
            closedStats.games.chess.playing,
            initialStats.games.chess.playing,
          );
          assert.equal(
            match.participants.find((p) => p.userId === b.user.id)?.result,
            "WIN",
          );
          assert.equal(
            match.participants.find((p) => p.userId === a.user.id)?.result,
            "LOSE",
          );
          const stats = await tx.gameStat.findMany({
            where: { userId: { in: [a.user.id, b.user.id] } },
          });
          assert.equal(stats.find((s) => s.userId === b.user.id)?.wins, 1);
          assert.equal(stats.find((s) => s.userId === a.user.id)?.losses, 1);
          assert.ok(stats.every((s) => s.played === 1));
          await tx.gameRoom.updateMany({
            where: {
              collegeId: college.id,
              visibility: "PUBLIC",
              status: "WAITING",
            },
            data: { status: "CLOSED" },
          });
          const quickCtx = { params: Promise.resolve({ id: "chess" }) };
          const firstResponse = await routes.quick(
            authenticated(a.token, "rooms/chess/quick-match", {}),
            quickCtx,
          );
          assert.equal(firstResponse.status, 200);
          const first = await firstResponse.json();
          assert.equal(first.isNew, true);
          const available = await routes.list(
            authenticated(a.token, "rooms?gameKey=chess"),
            context,
          );
          assert.equal(available.status, 200);
          assert.ok(
            (await available.json()).data.some(
              (r: { id: string }) => r.id === first.roomId,
            ),
          );
          const secondResponse = await routes.quick(
            authenticated(b.token, "rooms/chess/quick-match", {}),
            quickCtx,
          );
          assert.equal(secondResponse.status, 200);
          const second = await secondResponse.json();
          assert.equal(second.isNew, false);
          assert.equal(first.roomId, second.roomId);
          const members = await tx.roomMember.findMany({
            where: { roomId: first.roomId, leftAt: null },
          });
          assert.deepEqual(
            members.map((m) => m.userId).sort(),
            [a.user.id, b.user.id].sort(),
          );
          const filtered = await routes.list(
            authenticated(a.token, "rooms?gameKey=chess"),
            context,
          );
          assert.equal(filtered.status, 200);
          assert.ok(
            !(await filtered.json()).data.some(
              (r: { id: string }) => r.id === first.roomId,
            ),
          );
          throw rollback;
        }),
      { timeout: 30000 },
    ),
    (e) => e === rollback,
  );
});
