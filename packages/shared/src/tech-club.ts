import { flair } from "./flair";
import { z } from "zod";
import { id, page } from "./feed";
export const create = z
  .object({
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(12000),
  })
  .strict();
export const edit = create
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Enter a change");
export const grant = z.object({ role: z.literal("MAINTAINER") }).strict();
export const post = create.extend({
  id,
  authorName: z.string(),
  badges: flair.array(),
  createdAt: z.string().datetime(),
});
export const list = z.object({
  data: post.array(),
  nextCursor: id.nullable(),
  canWrite: z.boolean(),
});
export const query = page;
export type Input = z.infer<typeof create>;
export type Edit = z.infer<typeof edit>;
export type Query = z.infer<typeof query>;
export type Post = z.infer<typeof post>;
