import * as c from "@guild/shared/src/confessions";
import { comment, id } from "@guild/shared/src/feed";
import { withRoute, json } from "./routes";
import * as feed from "./services/feed";
import { Denied } from "./services/auth";
import { deanonymize } from "./moderation/confessions";
const auth = "access";
async function key(ctx: { params: Promise<{ id?: string }> }) {
  const parsed = id.safeParse((await ctx.params).id);
  if (!parsed.success) throw new Denied("NOT_FOUND", 404);
  return parsed.data;
}
export const list = withRoute({ auth, schema: c.query }, async (q, _, s) =>
  json(c.list.parse(await feed.confessions(s.user, q))),
);
export const publish = withRoute(
  { auth, schema: c.input },
  async (data, _, s) =>
    json(
      c.post.parse(await feed.confess(s.user, data.body, data.useSecretName)),
      201,
    ),
);
export const detail = withRoute({ auth }, async (_, req, s, ctx) =>
  json(c.post.parse(await feed.confession(s.user, await key(ctx)))),
);
export const reply = withRoute(
  { auth, schema: comment },
  async (data, _, s, ctx) =>
    json(await feed.reply(s.user, await key(ctx), data, true), 201),
);
export const today = withRoute({ auth }, async (_, req, s) =>
  json(
    c.post
      .nullable()
      .parse(
        (await feed.confessions(s.user, { sort: "top", limit: 1 }, new Date()))
          .data[0] ?? null,
      ),
  ),
);
export const reveal = withRoute(
  { auth, roles: ["MODERATOR", "ADMIN"], schema: c.reason },
  async (data, _, s, ctx) =>
    json(await deanonymize(s.user, await key(ctx), data)),
);
