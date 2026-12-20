import { z } from "zod";
import { id } from "./feed";
import { flair } from "./flair";
import { roles, BRANCH_CODES } from "./auth";
export const sgpa = z
  .number()
  .min(0)
  .max(10)
  .refine(
    (n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-9,
    "Use at most two decimal places",
  );
export const semester = z.number().int().min(1).max(12);
export const academic = z
  .object({ sgpa, semester: semester.nullable().optional() })
  .strict();
export const privacy = z.object({ showSgpaOnProfile: z.boolean() }).strict();
export const edit = z
  .object({
    bio: z.string().max(500).optional(),
    avatarUrl: z
      .string()
      .url()
      .max(2000)
      .refine((v) => /^https?:\/\//i.test(v))
      .nullable()
      .optional(),
  })
  .strict();
export const query = z.object({ userId: id.optional() }).strict();
export const grant = z
  .object({
    badgeKey: z.string().min(1).max(80),
    periodKey: z.string().min(1).max(80).optional(),
  })
  .strict();
export const importRow = z
  .object({ email: z.string().max(254), semester, gpaOrPercent: sgpa })
  .strict();
export const importInput = z.array(z.unknown()).max(10000);
export const importResult = z.object({
  imported: z.number().int(),
  skipped: z.number().int(),
  errors: z.array(z.object({ row: z.number().int(), reason: z.string() })),
});
const value = z.object({
  sgpa,
  semester: semester.nullable(),
  verified: z.boolean(),
});
export const profile = z
  .object({
    id,
    fullName: z.string(),
    branch: z.enum(BRANCH_CODES),
    admissionYear: z.number(),
    academicYear: z.number().nullable(),
    division: z.string(),
    bio: z.string().nullable(),
    avatarUrl: z.string().nullable(),
    flairs: flair.array(),
    owner: z.boolean(),
    secretName: z.string().nullable().optional(),
    email: z.string().optional(),
    roles: z.array(z.enum(roles)).optional(),
    showSgpaOnProfile: z.boolean().optional(),
    academic: value.nullable(),
    selfReport: value.nullable().optional(),
    stats: z.object({
      posts: z.number(),
      comments: z.number(),
      corner: z.number(),
      helpful: z.number(),
    }),
    activity: z.array(
      z.object({
        id,
        postId: id,
        kind: z.enum(["POST", "COMMENT"]),
        body: z.string(),
        createdAt: z.string().datetime(),
      }),
    ),
  })
  .strict();
export type Profile = z.infer<typeof profile>;
