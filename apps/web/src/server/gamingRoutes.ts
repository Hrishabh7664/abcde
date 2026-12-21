import { json, withRoute } from "./routes";
import { id } from "@guild/shared/src/feed";
import * as s from "@guild/shared/src/gaming";
import * as service from "./services/gaming";
import { Denied } from "./services/auth";
const auth = "access";
async function key(ctx: { params: Promise<{ id?: string }> }) {
  const result = id.safeParse((await ctx.params).id);
  if (!result.success) throw new Denied("NOT_FOUND", 404);
  return result.data;
}
export const create = withRoute(
  { auth, schema: s.createRoom },
  async (input, _, session) =>
    json(await service.create(session.user, input), 201),
);
export const list = withRoute(
  { auth, schema: s.roomsQuery },
  async (q, _, session) => json(await service.list(session.user, q)),
);
export const detail = withRoute({ auth }, async (_, req, session, c) =>
  json(await service.detail(session.user, await key(c))),
);
export const lookup = withRoute({ auth }, async (_, req, session, c) => {
  const code = s.code.safeParse(await key(c));
  if (!code.success) throw new Denied("NOT_FOUND", 404);
  return json(await service.lookup(session.user, code.data));
});
export const joinCode = withRoute({ auth }, async (_, req, session, c) => {
  const code = s.code.safeParse(await key(c));
  if (!code.success) throw new Denied("NOT_FOUND", 404);
  const room = await service.join(session.user, { code: code.data });
  return json(
    s.roomCreated.parse({
      roomId: room.id,
      gameKey: room.gameKey,
      code: room.code,
    }),
  );
});
export const quick = withRoute({ auth }, async (_, req, session, c) =>
  json(await service.quick(session.user, await key(c))),
);
export const games = withRoute({ auth }, async (_, req, session) =>
  json(await service.games(session.user)),
);
export const history = withRoute(
  { auth, schema: s.matchesQuery },
  async (q, _, session) => json(await service.history(session.user, q)),
);
import { read as readBoard } from "./services/leaderboards";
export const leaderboard = withRoute({ auth }, async (_, req, session) =>
  json(await readBoard(session.user, "GAMING_OVERALL_ALL_TIME")),
);
export const presence = withRoute({ auth }, async (_, req, session) =>
  json(await service.presence(session.user)),
);
export const lobbyStats = withRoute({ auth }, async (_, req, session) =>
  json(await service.lobbyStats(session.user)),
);
const internal = true;
export const socketCreate = withRoute(
  { internal, auth, schema: s.createRoom },
  async (input, _, session) =>
    json(await service.create(session.user, input), 201),
);
export const socketJoin = withRoute(
  { internal, auth, schema: s.join },
  async (input, _, session) => json(await service.join(session.user, input)),
);
export const socketReady = withRoute(
  { internal, auth, schema: s.ready },
  async (input, _, session) =>
    json(await service.ready(session.user, input.roomId, input.ready)),
);
export const socketStart = withRoute(
  { internal, auth, schema: s.roomKey },
  async (input, _, session) =>
    json(await service.start(session.user, input.roomId)),
);
export const offline = withRoute(
  { internal, schema: s.offline },
  async (input) => json(await service.offline(input.roomId, input.userId)),
);
export const complete = withRoute(
  { internal, schema: s.complete },
  async (input) => json(await service.complete(input)),
);
export const abandon = withRoute(
  { internal, schema: s.complete.pick({ matchId: true }) },
  async (input) => json(await service.abandon(input.matchId)),
);
export const recover = withRoute({ internal }, async () =>
  json(await service.recover()),
);
