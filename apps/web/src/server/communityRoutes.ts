import { json, withRoute } from "./routes";
import * as c from "@campus/shared/src/communities";
import { id, ok, query } from "@campus/shared/src/feed";
import { Denied } from "./services/auth";
import * as service from "./services/communities";
import { list as timeline } from "./services/feed";
async function key(ctx: { params: Promise<{ id?: string }> }) {
  const parsed = id.safeParse((await ctx.params).id);
  if (!parsed.success) throw new Denied("NOT_FOUND", 404);
  return parsed.data;
}
const auth = "access";
export const list = withRoute({ auth, schema: c.directory }, async (q, _, s) =>
  json(await service.list(s.user, q)),
);
export const create = withRoute(
  { auth, schema: c.createGroup },
  async (input, _, s) => json(await service.create(s.user, input), 201),
);
export const detail = withRoute({ auth }, async (_, req, s, ctx) =>
  json(await service.detail(s.user, await key(ctx))),
);
export const edit = withRoute(
  { auth, schema: c.editGroup },
  async (input, _, s, ctx) =>
    json(await service.edit(s.user, await key(ctx), input)),
);
const change = (joining: boolean) =>
  withRoute({ auth }, async (_, req, s, ctx) =>
    json(await service.membership(s.user, await key(ctx), joining)),
  );
export const join = change(true),
  leave = change(false);
export const posts = withRoute({ auth, schema: query }, async (q, _, s, ctx) =>
  json(await timeline(s.user, q, await key(ctx))),
);
export const remove = withRoute(
  { auth, schema: c.removal },
  async (input, _, s, ctx) =>
    json(ok.parse(await service.remove(s.user, await key(ctx), input))),
);
