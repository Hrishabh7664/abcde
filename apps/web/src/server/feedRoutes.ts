import { NextResponse } from "next/server";
import * as f from "@campus/shared/src/feed";
import { json, withRoute } from "./routes";
import { Denied } from "./services/auth";
import * as service from "./services/feed";
async function key(ctx: { params: Promise<{ id?: string }> }) {
  const result = f.id.safeParse((await ctx.params).id);
  if (!result.success) throw new Denied("NOT_FOUND", 404);
  return result.data;
}
export const list = withRoute(
  { auth: "access", schema: f.query },
  async (q, _, s) => json(await service.list(s.user, q)),
);
export const publish = withRoute(
  { auth: "access", schema: f.createPost },
  async (input, _, s) => json(await service.publish(s.user, input), 201),
);
export const detail = withRoute({ auth: "access" }, async (_, req, s, c) =>
  json(await service.detail(s.user, await key(c))),
);
export const comments = withRoute(
  { auth: "access", schema: f.page },
  async (input, _, s, c) =>
    json(await service.comments(s.user, await key(c), input)),
);
export const reply = withRoute(
  { auth: "access", schema: f.comment },
  async (input, _, s, c) =>
    json(await service.reply(s.user, await key(c), input), 201),
);
export const vote = withRoute(
  { auth: "access", schema: f.vote },
  async (input, _, s, c) =>
    json(await service.vote(s.user, await key(c), input)),
);
export const choose = withRoute(
  { auth: "access", schema: f.poll },
  async (input, _, s, c) =>
    json(await service.choose(s.user, await key(c), input)),
);
export const report = withRoute(
  { auth: "access", schema: f.report },
  async (input, _, s, c) =>
    json(await service.report(s.user, await key(c), input), 201),
);
export const save = withRoute({ auth: "access" }, async (input, _, s, c) =>
  json(await service.bookmark(s.user, await key(c), true)),
);
export const unsave = withRoute({ auth: "access" }, async (input, _, s, c) =>
  json(await service.bookmark(s.user, await key(c), false)),
);
export const image = withRoute(
  { auth: "access", schema: f.signed },
  async (q, _, s, c) => {
    const result = await service.image(s.user, await key(c), q);
    const headers = { "Cache-Control": "private, no-store" };
    return typeof result === "string"
      ? NextResponse.redirect(result, { headers })
      : new NextResponse(new Uint8Array(result), {
          headers: {
            ...headers,
            "Content-Type": "image/webp",
            "X-Content-Type-Options": "nosniff",
          },
        });
  },
);
