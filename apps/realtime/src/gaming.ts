import type { Server, Socket } from "socket.io";
import { z } from "zod";
import * as s from "@guild/shared/src/gaming";
import { id } from "@guild/shared/src/feed";
import { RoomManager } from "./roomManager";
import { MatchManager } from "./matchManager";
import { internalFetch } from "./internal";
import { webSession } from "./server";
const startResponse = z.object({
  matchId: id,
  players: z.array(z.object({ userId: id })).length(2),
  room: s.room,
});
export function attachGaming(io: Server, graceMs = 30000) {
  const rooms = new RoomManager(),
    matches = new MatchManager(io);
  const grace = new Map<string, ReturnType<typeof setTimeout>>();
  const expired = new Set<string>();
  const key = (roomId: string, userId: string) => roomId + ":" + userId;
  function roomUpdate(room: s.Room) {
    rooms.rooms.set(room.id, room);
    io.to("room:" + room.id).emit("room:state", room);
  }
  function clearGrace(roomId: string, userId: string) {
    const k = key(roomId, userId),
      timer = grace.get(k);
    if (timer) clearTimeout(timer);
    grace.delete(k);
    expired.delete(k);
  }
  async function departure(roomId: string, userId: string) {
    const live = matches.get(roomId);
    if (live && !live.finished) {
      await matches.forfeit(roomId, userId);
      return;
    }
    const answer = s.leaveResult.parse(
      await internalFetch("/api/internal/gaming/offline", { roomId, userId }),
    );
    if (answer.room) roomUpdate(answer.room);
    if (answer.closed) rooms.rooms.delete(roomId);
    io.to("room:" + roomId).emit("room:member_left", { roomId, userId });
  }
  io.on("connection", (socket: Socket) => {
    const userId = String(socket.data.userId),
      access = String(socket.data.access);
    const joined = new Set<string>();
    let minute = 0,
      count = 0;
    function event<T>(
      name: string,
      schema: z.ZodType<T>,
      work: (input: T) => Promise<unknown>,
    ) {
      socket.on(name, async (raw: unknown, ack: unknown) => {
        const send = typeof ack === "function" ? ack : () => {};
        try {
          const now = Math.floor(Date.now() / 60000);
          if (minute !== now) {
            minute = now;
            count = 0;
          }
          if (++count > 90) throw Error("Rate limited");
          const input = schema.safeParse(raw);
          if (!input.success) throw Error("Invalid request");
          if ((await webSession(access)) !== userId)
            throw Error("Invalid session");
          const data = await work(input.data);
          send({ ok: true, data });
        } catch (error) {
          send({
            ok: false,
            error:
              error instanceof Error ? error.message : "Room request failed",
          });
        }
      });
    }
    function requireRoom(roomId: string) {
      if (!joined.has(roomId) || !rooms.has(roomId, userId, socket.id))
        throw Error("Join the room first");
    }
    event("room:create", s.createRoom, async (input) =>
      s.roomCreated.parse(
        await internalFetch("/api/internal/gaming/create", input, access),
      ),
    );
    event("room:join", s.join, async (input) => {
      const initial = s.room.parse(
        await internalFetch("/api/internal/gaming/join", input, access),
      );
      return rooms.serialize(initial.id, async () => {
        let room = s.room.parse(
          await internalFetch(
            "/api/internal/gaming/join",
            { roomId: initial.id },
            access,
          ),
        );
        if (!room.members.some((m) => m.userId === userId))
          throw Error("Room unavailable");
        if (!socket.connected) {
          await departure(room.id, userId);
          throw Error("Disconnected");
        }
        clearGrace(room.id, userId);
        await socket.join("room:" + room.id);
        joined.add(room.id);
        rooms.attach(room.id, userId, socket.id);
        roomUpdate(room);
        const member = room.members.find((m) => m.userId === userId);
        socket.to("room:" + room.id).emit("room:member_joined", {
          roomId: room.id,
          userId,
          name: member?.name,
        });
        if (
          room.autoStart &&
          room.status === "WAITING" &&
          room.members.every((m) => rooms.connected(room.id, m.userId))
        ) {
          const response = startResponse.parse(
            await internalFetch(
              "/api/internal/gaming/start",
              { roomId: room.id },
              access,
            ),
          );
          room = response.room;
          roomUpdate(room);
          matches.broadcast(
            matches.start(room.id, response.matchId, response.players),
          );
        }
        const live = matches.get(room.id);
        if (
          room.isCompetitionMatch &&
          live &&
          !live.finished &&
          !live.pending
        ) {
          const absent = live.state.players.find(
            (p) =>
              p.userId !== userId &&
              !rooms.connected(room.id, p.userId) &&
              expired.has(key(room.id, p.userId)),
          );
          if (absent) {
            expired.delete(key(room.id, absent.userId));
            await matches.forfeit(room.id, absent.userId);
          }
        }
        if (live) {
          socket.emit("match:state", matches.payload(live));
          if (live.finished) socket.emit("match:end", live.finished);
        }
        socket
          .to("room:" + room.id)
          .emit("room:reconnected", { roomId: room.id, userId });
        return room;
      });
    });
    event("room:ready", s.ready, async (input) =>
      rooms.serialize(input.roomId, async () => {
        requireRoom(input.roomId);
        const room = s.room.parse(
          await internalFetch("/api/internal/gaming/ready", input, access),
        );
        roomUpdate(room);
        io.to("room:" + room.id).emit("room:ready_changed", {
          roomId: room.id,
          userId,
          ready: input.ready,
        });
        return room;
      }),
    );
    event("room:start", s.roomKey, async (input) =>
      rooms.serialize(input.roomId, async () => {
        requireRoom(input.roomId);
        const known = rooms.rooms.get(input.roomId);
        if (
          !known ||
          known.members.some((m) => !rooms.connected(known.id, m.userId))
        )
          throw Error("Both players must be connected");
        const response = startResponse.parse(
          await internalFetch("/api/internal/gaming/start", input, access),
        );
        const live = matches.start(
          response.room.id,
          response.matchId,
          response.players,
        );
        roomUpdate(response.room);
        matches.broadcast(live);
        return response.room;
      }),
    );
    event("match:intent", s.intent, async (input) =>
      rooms.serialize(input.roomId, async () => {
        requireRoom(input.roomId);
        await matches.move(input.roomId, userId, input.intent);
        return { ok: true };
      }),
    );
    event("room:leave", s.roomKey, async (input) =>
      rooms.serialize(input.roomId, async () => {
        requireRoom(input.roomId);
        clearGrace(input.roomId, userId);
        await departure(input.roomId, userId);
        await socket.leave("room:" + input.roomId);
        joined.delete(input.roomId);
        rooms.detach(input.roomId, userId, socket.id);
        return { ok: true };
      }),
    );
    socket.on("disconnect", () => {
      for (const roomId of joined) {
        rooms.detach(roomId, userId, socket.id);
        void rooms
          .serialize(roomId, async () => {
            if (rooms.connected(roomId, userId)) return;
            const live = matches.get(roomId);
            if (live && !live.finished && !live.pending) {
              const k = key(roomId, userId);
              clearGrace(roomId, userId);
              io.to("room:" + roomId).emit("room:disconnected", {
                roomId,
                userId,
                graceMs,
              });
              const timer = setTimeout(() => {
                grace.delete(k);
                void rooms
                  .serialize(roomId, async () => {
                    if (rooms.connected(roomId, userId)) return;
                    const known = rooms.rooms.get(roomId);
                    if (known?.isCompetitionMatch) {
                      const peer = live.state.players.find(
                        (p) => p.userId !== userId,
                      )!;
                      if (!rooms.connected(roomId, peer.userId)) {
                        if (grace.has(key(roomId, peer.userId))) {
                          expired.add(k);
                          return;
                        }
                        expired.delete(key(roomId, peer.userId));
                        await matches.abandon(roomId);
                        return;
                      }
                    }
                    await matches.forfeit(roomId, userId);
                  })
                  .catch(() => {});
              }, graceMs);
              timer.unref();
              grace.set(k, timer);
            } else if (!live) await departure(roomId, userId);
          })
          .catch(() => {});
      }
    });
  });
  return { rooms, matches };
}
