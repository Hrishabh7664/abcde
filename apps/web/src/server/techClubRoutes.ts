import * as schema from "@guild/shared/src/tech-club";
import { id } from "@guild/shared/src/feed";
import { json, withRoute } from "./routes";
import * as service from "./services/techClub";
import { Denied } from "./services/auth";
async function key(ctx: { params: Promise<{ id?: string }> }) {
  const result = id.safeParse((await ctx.params).id);
  if (!result.success) throw new Denied("NOT_FOUND", 404);
  return result.data;
}
const auth = "access";
export const list = withRoute({ auth, schema: schema.query }, async (q, _, s) =>
  json(await service.list(s.user, q)),
);
export const detail = withRoute({ auth }, async (_, req, s, c) =>
  json(await service.detail(s.user, await key(c))),
);
export const create = withRoute(
  { auth, roles: ["MAINTAINER"], schema: schema.create },
  async (input, _, s) => json(await service.create(s.user, input), 201),
);
export const edit = withRoute(
  { auth, roles: ["MAINTAINER"], schema: schema.edit },
  async (input, _, s, c) =>
    json(await service.edit(s.user, await key(c), input)),
);
export const remove = withRoute(
  { auth, roles: ["MAINTAINER"] },
  async (_, req, s, c) => json(await service.remove(s.user, await key(c))),
);
export const grant = withRoute(
  { auth, roles: ["ADMIN"], schema: schema.grant },
  async (_, req, s, c) => json(await service.grant(s.user, await key(c))),
);
