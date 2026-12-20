import { flair } from "./flair";
import { z } from "zod";
export const id = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const text = (n: number) => z.string().trim().min(1).max(n);
export const visibility = z.enum([
  "COLLEGE",
  "BRANCH",
  "YEAR",
  "DIVISION",
  "COMMUNITY",
]);
const type = z.enum(["TEXT", "QUESTION", "POLL", "LINK", "IMAGE"]);
export const createPost = z
  .object({
    type,
    body: text(5000),
    title: text(160).optional(),
    visibility,
    communityId: id.optional(),
    isAnonymous: z.boolean().default(false),
    useSecretName: z.boolean().optional(),
    options: z.array(text(100)).min(2).max(8).optional(),
    image: z
      .string()
      .max(6990540)
      .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/)
      .optional(),
  })
  .strict()
  .refine(
    (x) =>
      (x.type === "POLL") === !!x.options &&
      new Set(x.options).size === (x.options?.length ?? 0),
    "Choose 2–8 distinct poll options",
  )
  .refine(
    (x) => (x.visibility === "COMMUNITY") === !!x.communityId,
    "Choose a community",
  )
  .refine(
    (x) => !x.useSecretName || x.isAnonymous,
    "Secret names require anonymous posting",
  )
  .refine((x) => (x.type === "IMAGE") === !!x.image, "Select an image")
  .refine(
    (x) =>
      x.type !== "LINK" ||
      (/^https?:\/\//i.test(x.body) &&
        z.string().url().safeParse(x.body).success),
    "Use a full web URL",
  );
export const comment = z
  .object({
    body: text(2000),
    parentId: id.optional(),
    isAnonymous: z.boolean().default(false),
  })
  .strict();
export const vote = z
  .object({ value: z.union([z.literal(1), z.literal(-1)]) })
  .strict();
export const poll = z.object({ optionId: id }).strict();
export const report = z
  .object({ reason: text(100), note: text(500).optional() })
  .strict();
export const page = z
  .object({
    cursor: id.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export const query = page.extend({
  sort: z.enum(["trending", "top", "new"]).default("trending"),
  scope: z.enum(["college", "branch", "year", "division"]).default("college"),
  q: text(100).optional(),
  saved: z.literal("1").optional(),
});
export const signed = z
  .object({ expires: z.coerce.number().int(), sig: id })
  .strict();
const author = z.discriminatedUnion("anonymous", [
  z.object({ anonymous: z.literal(true), name: z.string() }).strict(),
  z
    .object({
      anonymous: z.literal(false),
      name: z.string(),
      id,
      badges: z.array(flair),
    })
    .strict(),
]);
const base = z
  .object({
    id,
    author,
    isAnonymous: z.boolean(),
    body: z.string(),
    createdAt: z.string().datetime(),
    score: z.number(),
  })
  .strict();
export const publicComment = base.extend({
  parentId: id.nullable(),
  helpfulCount: z.number().int().nonnegative(),
  isHelpfulByMe: z.boolean(),
});
export const publicPost = base.extend({
  type: type.or(z.literal("CONFESSION")),
  title: z.string().nullable(),
  visibility,
  communityId: id.nullable(),
  image: z.string().nullable(),
  commentCount: z.number(),
  bookmarked: z.boolean(),
  myVote: z.number(),
  options: z.array(
    z.object({ id, label: z.string(), count: z.number(), chosen: z.boolean() }),
  ),
});
const nextCursor = id.nullable();
export const thread = z.object({ data: publicComment.array(), nextCursor });
export const feed = z.object({
  data: publicPost.array(),
  nextCursor,
  people: z.array(z.object({ id, name: z.string() })),
  communities: z.array(z.object({ id, name: z.string(), slug: id })),
});
export const ok = z.object({ ok: z.literal(true) });
export type Post = z.infer<typeof publicPost>;
export type Reply = z.infer<typeof publicComment>;
export type Draft = z.infer<typeof createPost>;
export type Query = z.infer<typeof query>;
