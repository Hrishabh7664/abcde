import { z } from "zod";
import { id } from "./feed";
import { flair } from "./flair";
export const helpful = z.object({
  count: z.number().int().nonnegative(),
  isHelpfulByMe: z.boolean(),
});
export const board = z
  .string()
  .regex(
    /^(ACADEMIC_(?:ALL_TIME|BRANCH_(?:it|ce|ecs|aids|mca)_ALL_TIME|YEAR_[1-4]_ALL_TIME)|COMMUNITY_ALL_TIME|GAMING_OVERALL_ALL_TIME)$/,
  );
export const query = z.object({ board }).strict();
export const row = z.object({
  userId: id,
  rank: z.number().int().positive(),
  value: z.number(),
  verified: z.boolean(),
  computedAt: z.string().datetime(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  branch: z.string(),
  year: z.number().nullable(),
  badges: flair.array(),
});
export const snapshot = z.object({ board, data: row.array().max(50) });
export const summary = z.object({
  computed: z.object({
    academic: z.number().int(),
    community: z.number().int(),
    gaming: z.number().int(),
  }),
  badgesAwarded: z.number().int(),
});
export type Row = z.infer<typeof row>;
