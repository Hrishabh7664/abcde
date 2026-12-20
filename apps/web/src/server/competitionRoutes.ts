import { json, withRoute } from "./routes";
import * as s from "@guild/shared/src/competition";
import * as service from "./services/competition";
import { id } from "@guild/shared/src/feed";
import { Denied } from "./services/auth";
async function key(ctx: { params: Promise<{ id?: string }> }) {
  const p = id.safeParse((await ctx.params).id);
  if (!p.success) throw new Denied("NOT_FOUND", 404);
  return p.data;
}
const auth = "access";
export const create = withRoute(
  { auth, schema: s.input, userRateLimit: 5 },
  async (input, _, session) =>
    json(await service.createCompetition(session.user, input), 201),
);
export const list = withRoute(
  { auth, schema: s.query },
  async (q, _, session) => json(await service.list(session.user, q)),
);
export const detail = withRoute({ auth }, async (_, req, session, c) =>
  json(await service.detail(session.user, await key(c))),
);
export const start = withRoute({ auth }, async (_, req, session, c) =>
  json(await service.startCompetition(session.user, await key(c))),
);
export const search = withRoute(
  { auth, schema: s.search },
  async (q, _, session) => json(await service.search(session.user, q)),
);
