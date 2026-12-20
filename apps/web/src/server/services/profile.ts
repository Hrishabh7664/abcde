import type { z } from "zod";
import * as schema from "@guild/shared/src/profile";
import {
  academicYearFromAdmission,
  collegeEmailSchema,
} from "@guild/shared/src/auth";
import { ok } from "@guild/shared/src/feed";
import { audience } from "./feed";
import { Denied } from "./auth";
import type { Account } from "../repositories/users";
import * as repo from "../repositories/profile";
export async function view(user: Account, id = user.id) {
  const row = await repo.get(user.collegeId, id);
  if (!row?.profile) throw new Denied("NOT_FOUND", 404);
  const owner = user.id === id;
  const { viewer } = await audience(user);
  const stats = await repo.activity(viewer, id);
  const p = row.profile;
  const verified = row.academicRecords[0];
  const self = row.selfReport
    ? {
        sgpa: Number(row.selfReport.sgpa),
        semester: row.selfReport.semester,
        verified: false,
      }
    : null;
  return schema.profile.parse({
    id,
    fullName: p.fullName,
    branch: p.branch,
    admissionYear: p.admissionYear,
    academicYear: academicYearFromAdmission(p.admissionYear, p.branch),
    division: p.division,
    bio: p.bio,
    avatarUrl: p.avatarUrl,
    flairs: repo.flairs(row),
    owner,
    ...(owner
      ? {
          email: row.email,
          roles: row.roles.map((r) => r.role),
          showSgpaOnProfile: p.showSgpaOnProfile,
          selfReport: self,
          secretName: p.secretName,
        }
      : {}),
    academic: verified
      ? {
          sgpa: Number(verified.gpaOrPercent),
          semester: verified.semester,
          verified: true,
        }
      : owner || p.showSgpaOnProfile
        ? self
        : null,
    stats: {
      posts: stats.posts,
      comments: stats.comments,
      corner: stats.corner,
      helpful: stats.helpful,
    },
    activity: stats.rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}
export function assertCanEditProfile(user: Account, id?: string) {
  if (id && id !== user.id) throw new Denied("FORBIDDEN", 403);
}
export async function edit(
  user: Account,
  input: z.infer<typeof schema.edit> | z.infer<typeof schema.privacy>,
) {
  if (!(await repo.edit(user.collegeId, user.id, input)).count)
    throw new Denied("NOT_FOUND", 404);
  return view(user);
}
export async function academic(
  user: Account,
  input: z.infer<typeof schema.academic>,
) {
  if (!user.profile) throw new Denied("NOT_FOUND", 404);
  await repo.selfReport(user.id, input);
  return view(user);
}
function admin(user: Account) {
  if (!user.roles.some((r) => r.role === "ADMIN"))
    throw new Denied("FORBIDDEN", 403);
}
export async function award(
  user: Account,
  id: string,
  input: z.infer<typeof schema.grant>,
) {
  admin(user);
  if (!(await repo.award(user.collegeId, user.id, id, input)))
    throw new Denied("NOT_FOUND", 404);
  return ok.parse({ ok: true });
}
export async function imports(user: Account, input: unknown[]) {
  admin(user);
  const errors: { row: number; reason: string }[] = [],
    rows: { row: number; data: z.infer<typeof schema.importRow> }[] = [];
  for (const [index, raw] of input.entries()) {
    const row = index + 1;
    const gpa = (raw as { gpaOrPercent?: unknown } | null)?.gpaOrPercent;
    if (typeof gpa === "number" && (gpa < 0 || gpa > 10))
      throw new Denied("VALIDATION", 400);
    const parsed = schema.importRow.safeParse(raw);
    if (
      !parsed.success ||
      !collegeEmailSchema.safeParse(parsed.data.email).success
    ) {
      errors.push({ row, reason: "Invalid email, semester or GPA" });
      continue;
    }
    rows.push({ row, data: parsed.data });
  }
  const result = await repo.importRecords(user.collegeId, user.id, rows);
  return schema.importResult.parse({
    imported: result.imported,
    skipped: input.length - result.imported,
    errors: [...errors, ...result.errors].sort((a, b) => a.row - b.row),
  });
}
