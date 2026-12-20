import { flair } from "./flair";
import { z } from "zod";
import { id, page, publicPost } from "./feed";
export const status = z.enum([
  "OPEN",
  "UNDER_REVIEW",
  "RESPONSE_RECEIVED",
  "RESOLVED",
]);
export type Status = z.infer<typeof status>;
export const labels: Record<Status, string> = {
  OPEN: "Open",
  UNDER_REVIEW: "Under Review",
  RESPONSE_RECEIVED: "Response Received",
  RESOLVED: "Resolved",
};
export const advance: Partial<Record<Status, Status>> = {
  OPEN: "UNDER_REVIEW",
  UNDER_REVIEW: "RESPONSE_RECEIVED",
  RESPONSE_RECEIVED: "RESOLVED",
};
export const create = z
  .object({
    type: z.literal("QUESTION").default("QUESTION"),
    visibility: z.literal("COLLEGE").default("COLLEGE"),
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(5000),
    isAnonymous: z.boolean().default(false),
  })
  .strict();
export const change = z.object({ status }).strict();
export const reply = z
  .object({ body: z.string().trim().min(1).max(5000) })
  .strict();
export const query = page.extend({
  sort: z.enum(["most_supported", "recent"]).default("most_supported"),
  status: status.optional(),
});
export const official = z
  .object({
    id,
    body: z.string(),
    name: z.string(),
    role: z.literal("COLLEGE_REP"),
    badges: flair.array(),
    isVerified: z.boolean(),
    createdAt: z.string().datetime(),
  })
  .strict();
export const question = z
  .object({
    post: publicPost.refine(
      (p) =>
        p.type === "QUESTION" &&
        p.visibility === "COLLEGE" &&
        !!p.title &&
        !p.communityId,
    ),
    status,
    isOfficial: z.boolean(),
    resolvedAt: z.string().datetime().nullable(),
    responses: official.array(),
    support: z.number().int(),
  })
  .strict();
export const list = z
  .object({
    data: question.array(),
    nextCursor: id.nullable(),
    canRespond: z.boolean(),
    canAdvance: z.boolean(),
    canReopen: z.boolean(),
  })
  .strict();
export const ranking = z
  .object({
    postId: id,
    rank: z.number().int().positive(),
    support: z.number().int(),
  })
  .strict();
export const board = z
  .object({
    day: z.string(),
    data: ranking.extend({ title: z.string(), status }).array().max(50),
  })
  .strict();
export type Question = z.infer<typeof question>;
export type List = z.infer<typeof list>;
export type Query = z.infer<typeof query>;
export type Board = z.infer<typeof board>;
