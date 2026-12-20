import { z } from "zod";
import { page, publicPost, id } from "./feed";
export const input = z
  .object({
    body: z.string().trim().min(1).max(5000),
    isAnonymous: z.literal(true).optional(),
    useSecretName: z.boolean().optional(),
  })
  .strict();
export const query = page.extend({
  sort: z.enum(["top", "recent"]).default("top"),
});
export const post = publicPost.refine(
  (p) =>
    p.type === "CONFESSION" &&
    p.isAnonymous &&
    p.author.anonymous &&
    p.visibility === "COLLEGE" &&
    !p.communityId &&
    !p.image,
);
export const list = z.object({ data: post.array(), nextCursor: id.nullable() });
export const reason = z
  .object({ reason: z.string().trim().min(1).max(300) })
  .strict();
export const identity = z.object({ authorId: id }).strict();
