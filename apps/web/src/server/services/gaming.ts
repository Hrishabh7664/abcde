import * as s from "@guild/shared/src/gaming";
import * as repo from "../repositories/gaming";
import { atomic, type Account } from "../repositories/users";
import { listAcceptedFriends } from "./friends";
import { Denied } from "./auth";
import { onCompetitionMatchComplete } from "./competition";
import { terminalWork } from "../repositories/competition";
import * as lobbyStatsRepo from "../repositories/lobbyStats";
import { getOnlineUsers } from "../internal/realtime";
function missing(): never {
  throw new Denied("NOT_FOUND", 404);
}
function invalid(
  message: string,
  fieldErrors?: Record<string, string[]>,
): never {
  throw new Denied("VALIDATION", 400, message, fieldErrors);
}
function forbidden(): never {
  throw new Denied("FORBIDDEN", 403);
}
function isMember(row: repo.RoomRow, userId: string) {
  return row.members.some((m) => m.userId === userId);
}
function view(row: repo.RoomRow | null, userId: string) {
  if (!row) missing();
  return s.room.parse(repo.dto(row, userId));
}
function created(row: s.Room) {
  return s.roomCreated.parse({
    roomId: row.id,
    gameKey: row.gameKey,
    code: row.code,
  });
}
async function gameFor(input: s.CreateRoom, allowUnavailable = false) {
  const g = await repo.game(input.gameKey);
  if (!g) invalid("Game is not available yet");
  if (!allowUnavailable && (!g.available || g.key !== "chess"))
    invalid("Game is not available yet");
  if (input.capacity < g.minPlayers || input.capacity > g.maxPlayers)
    invalid("Invalid room capacity", {
      capacity: [`Choose a capacity from ${g.minPlayers} to ${g.maxPlayers}.`],
    });
  return g;
}
export async function create(user: Account, input: s.CreateRoom) {
  const g = await gameFor(input, true);
  return atomic(async () =>
    created(
      view(await repo.create(user.collegeId, user.id, g.id, input), user.id),
    ),
  );
}
export async function list(user: Account, q: s.RoomsQuery) {
  const rows = await repo.list(user.collegeId, q);
  return s.roomList.parse({
    data: rows.slice(0, q.limit).map((r) => repo.dto(r, user.id)),
    nextCursor: rows.length > q.limit ? rows[q.limit - 1].id : null,
  });
}
export async function detail(user: Account, id: string) {
  const row = await repo.find(user.collegeId, id);
  if (!row || (row.visibility === "PRIVATE" && !isMember(row, user.id)))
    missing();
  return view(row, user.id);
}
export async function lookup(user: Account, code: string) {
  const row = await repo.findCode(user.collegeId, code);
  if (!row) missing();
  return s.roomCreated.parse({
    roomId: row.id,
    gameKey: row.game.key,
    code: null,
  });
}
async function enter(user: Account, row: repo.RoomRow, byCode: boolean) {
  if (!row.game.available || row.game.key !== "chess")
    invalid("Game unavailable");
  if (row.isCompetitionMatch && row.matches[0]?.competition?.status === "OPEN")
    invalid("Competition has not started");
  if (isMember(row, user.id)) return view(row, user.id);
  if (row.isCompetitionMatch) missing();
  if (row.status !== "WAITING") invalid("Room is no longer waiting");
  if (row.visibility === "PRIVATE" && !byCode) missing();
  if (row.members.length >= row.capacity) invalid("Room is full");
  await repo.join(row.id, user.id);
  return view(await repo.find(user.collegeId, row.id), user.id);
}
export function join(
  user: Account,
  input: { roomId: string } | { code: string },
) {
  return atomic(async () => {
    const target =
      "code" in input
        ? await repo.findCode(user.collegeId, input.code)
        : await repo.find(user.collegeId, input.roomId);
    if (!target) missing();
    const row = await repo.lock(user.collegeId, target.id);
    if (!row || ("code" in input && row.code !== input.code)) missing();
    return enter(user, row, "code" in input);
  });
}
export function quick(user: Account, key: string) {
  return atomic(async () => {
    await repo.lockCollege(user.collegeId);
    const source = await repo.find(user.collegeId, key);
    const parsed = s.gameKey.safeParse(source?.game.key ?? key);
    if (!parsed.success) missing();
    const input = s.createRoom.parse({
      gameKey: parsed.data,
      visibility: "PUBLIC",
      capacity: 2,
    });
    const g = await gameFor(input);
    for (const candidate of await repo.waiting(user.collegeId, g.id)) {
      const row = await repo.lock(user.collegeId, candidate.id);
      if (
        row?.status === "WAITING" &&
        (isMember(row, user.id) || row.members.length < row.capacity)
      ) {
        return s.quickResult.parse({
          ...created(await enter(user, row, false)),
          isNew: false,
        });
      }
    }
    const room = view(
      await repo.create(user.collegeId, user.id, g.id, input),
      user.id,
    );
    return s.quickResult.parse({ ...created(room), isNew: true });
  });
}
export function ready(user: Account, id: string, ready: boolean) {
  return atomic(async () => {
    const row = await repo.lock(user.collegeId, id);
    if (!row || !isMember(row, user.id)) missing();
    if (row.status !== "WAITING" || row.isCompetitionMatch)
      invalid("Room readiness cannot be changed");
    await repo.ready(id, user.id, ready);
    return view(await repo.find(user.collegeId, id), user.id);
  });
}
export function start(user: Account, id: string) {
  return atomic(async () => {
    const row = await repo.lock(user.collegeId, id);
    if (!row || !isMember(row, user.id)) missing();
    if (!row.autoStart && row.hostId !== user.id) forbidden();
    if (row.autoStart && row.matches[0]?.competition?.status !== "STARTED")
      invalid("Competition has not started");
    if (
      row.status !== "WAITING" ||
      !row.game.available ||
      row.game.key !== "chess" ||
      row.members.length !== 2 ||
      row.members.length > row.capacity ||
      row.members.some((m) => !m.ready)
    )
      invalid("Two ready players required");
    const started = await repo.start(row);
    return {
      ...started,
      room: view(await repo.find(user.collegeId, id), user.id),
    };
  });
}
export function offline(id: string, userId: string) {
  return atomic(async () => {
    const initial = await repo.offlineRoom(id, userId);
    if (!initial)
      return s.leaveResult.parse({ roomId: id, closed: true, room: null });
    const row = await repo.lock(initial.collegeId, id);
    if (!row || !isMember(row, userId))
      return s.leaveResult.parse({ roomId: id, closed: true, room: null });
    if (row.status === "IN_PROGRESS") invalid("Match is in progress");
    if (row.status === "WAITING" && !row.isCompetitionMatch)
      await repo.leave(row, userId);
    const updated = await repo.find(initial.collegeId, id);
    return s.leaveResult.parse({
      roomId: id,
      closed: updated?.status === "CLOSED",
      room: updated ? repo.dto(updated, updated.hostId) : null,
    });
  });
}
export async function games(user: Account) {
  return s.games.parse(await repo.games(user.collegeId));
}
export async function history(user: Account, q: s.MatchesQuery) {
  const rows = await repo.history(user.collegeId, user.id, q);
  return s.history.parse({
    data: rows.slice(0, q.limit).map((r) => ({
      id: r.matchId,
      roomId: r.match.roomId,
      gameId: r.match.gameId,
      gameName: r.match.game.name,
      result: r.result,
      status: r.match.status,
      score: r.score,
      opponents: r.match.participants
        .filter((p) => p.userId !== user.id)
        .map((p) => p.user.profile?.fullName ?? "Student"),
      startedAt: r.match.startedAt.toISOString(),
      endedAt: r.match.endedAt?.toISOString() ?? null,
    })),
    nextCursor: rows.length > q.limit ? rows[q.limit - 1].matchId : null,
  });
}
export async function presence(user: Account) {
  return s.presence.parse(
    await repo.playing(user.collegeId, await listAcceptedFriends(user.id)),
  );
}
export async function lobbyStats(user: Account) {
  const [onlineUsers, counts] = await Promise.all([
    getOnlineUsers(),
    lobbyStatsRepo.counts(user.collegeId),
  ]);
  const games = Object.fromEntries(
    s.gameKey.options.map((key) => [
      key,
      counts[key] ?? { playing: 0, rooms: 0 },
    ]),
  );
  return s.lobbyStats.parse({ onlineUsers, games });
}
export async function complete(input: s.Complete) {
  const result = await repo.complete(input);
  if (result === "missing") missing();
  if (result === "invalid") invalid("Invalid match result");
  if (result === "conflict" && !(await repo.completionPending(input.matchId)))
    throw new Denied("CONFLICT", 409);
  const changes = await advance(input.matchId);
  if (result === "conflict" && !changes) throw new Denied("CONFLICT", 409);
  return {
    ...s.completed.parse({ matchId: input.matchId, status: "COMPLETED" }),
    changes,
  };
}
async function advance(matchId: string) {
  try {
    return await onCompetitionMatchComplete(matchId);
  } catch {
    console.error("Competition advancement failed", { matchId });
    throw new Denied("AUTH_INVALID", 500, "Competition advancement failed.");
  }
}
export async function abandon(matchId: string) {
  if (!(await repo.abandonCompetition(matchId)))
    throw new Denied("CONFLICT", 409);
  return { changes: await advance(matchId) };
}
export async function recover() {
  await repo.recover();
  for (const m of await terminalWork()) {
    const changes = await advance(m.id);
    if (changes && m.status === "ABANDONED")
      console.warn("Competition match recovered", {
        matchId: m.id,
        competitionId: m.competitionId,
        abandonedAt: m.endedAt,
        drawCount: (m.competitionMatch?.drawCount ?? 0) + 1,
      });
  }
  return { ok: true };
}
