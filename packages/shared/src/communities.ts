import { z } from "zod";
import { id, page } from "./feed";
export const editGroup = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(600),
  })
  .strict();
export const createGroup = editGroup.extend({
  visibility: z.literal("PUBLIC"),
});
export const directory = page.extend({
  tab: z.enum(["mine", "discover"]).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});
export const group = z
  .object({
    id,
    slug: id,
    name: z.string(),
    description: z.string(),
    visibility: z.enum(["PRIVATE", "PUBLIC"]),
    kind: z.enum([
      "ACADEMIC",
      "BRANCH",
      "YEAR",
      "DIVISION",
      "PUBLIC",
      "TECH_CLUB",
    ]),
    isAutoJoin: z.boolean(),
    memberCount: z.number().int().nonnegative(),
    joined: z.boolean(),
    owner: z.boolean(),
  })
  .strict();
export const groups = z.object({
  data: group.array(),
  nextCursor: id.nullable(),
});
export const removal = z
  .object({ postId: id, reason: z.string().trim().min(1).max(200) })
  .strict();
export type Group = z.infer<typeof group>;
export type Filter = z.infer<typeof directory>;
export type Details = z.infer<typeof editGroup>;
export function slugBase(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 76);
  return !base
    ? "community"
    : base.startsWith("academic-")
      ? "group-" + base
      : base;
}
