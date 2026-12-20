import * as c from "@guild/shared/src/corner";
import { id } from "@guild/shared/src/feed";
import { json, withRoute } from "./routes";
import { Denied } from "./services/auth";
import * as service from "./services/corner";
async function key(ctx: { params: Promise<{ id?: string }> }) {
  const result = id.safeParse((await ctx.params).id);
  if (!result.success) throw new Denied("NOT_FOUND", 404);
  return result.data;
}
const auth = "access";
export const ask = withRoute({ auth, schema: c.create }, async (input, _, s) =>
  json(await service.ask(s.user, input), 201),
);
export const list = withRoute({ auth, schema: c.query }, async (q, _, s) =>
  json(await service.list(s.user, q)),
);
export const board = withRoute({ auth }, async (_, req, s) =>
  json(await service.board(s.user)),
);
export const respond = withRoute(
  { auth, roles: ["COLLEGE_REP"], schema: c.reply },
  async (data, _, s, ctx) =>
    json(await service.respond(s.user, await key(ctx), data), 201),
);
export const change = withRoute(
  { auth, roles: ["COLLEGE_REP", "MODERATOR"], schema: c.change },
  async (data, _, s, ctx) =>
    json(await service.change(s.user, await key(ctx), data)),
);
