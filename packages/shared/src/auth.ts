import { z } from "zod";
import {
  BRANCH_CODES,
  ADMISSION_YEAR_MIN,
  academicYearFromAdmission,
  currentAcademicYearStart,
  type Branch,
} from "./branches";
export * from "./branches";
export const defaultDomain = "tsdcem.ac.in";
export function emailSchemas(
  domain = process.env.ALLOWED_EMAIL_DOMAIN ?? defaultDomain,
) {
  const shape = /^([a-z]+)\.([a-z]+)_([a-z]+)_(20\d{2})@([^@\s]+)$/;
  const collegeEmailSchema = z
    .string()
    .max(254)
    .superRefine((input, ctx) => {
      const fail = (message: string) =>
        ctx.addIssue({ code: "custom", message });
      if (/[A-Z]/.test(input)) return fail("Use lowercase letters only.");
      if (/_\d{2}@/.test(input))
        return fail("Use a four-digit admission year.");
      const m = shape.exec(input);
      if (!m)
        return fail(
          "Use firstname.lastname_branch_year with a dot and two underscores.",
        );
      if (m[5] !== domain)
        return fail("Use the college domain " + domain + ".");
      if (!BRANCH_CODES.includes(m[3] as Branch))
        return fail("Unknown branch. Use " + BRANCH_CODES.join(", ") + ".");
      const year = Number(m[4]);
      if (year < ADMISSION_YEAR_MIN || year > currentAcademicYearStart())
        return fail("Admission year is out of range.");
      if (!academicYearFromAdmission(year, m[3]))
        return fail("This program has ended.");
    })
    .transform((value) => value.toLowerCase());
  function fields(value: string) {
    const [, firstName, lastName, branch, year] = shape.exec(value)!;
    return {
      firstName,
      lastName,
      branch: branch as Branch,
      admissionYear: Number(year),
    };
  }
  const parsedCollegeEmail = collegeEmailSchema.transform(fields);
  const loginSchema = z
    .object({ email: collegeEmailSchema, password: z.string().min(1).max(256) })
    .strict();
  const signupSchema = loginSchema
    .extend({
      fullName: z.string().trim().min(1).max(120),
      branch: z.enum(BRANCH_CODES),
      admissionYear: z.number().int().min(ADMISSION_YEAR_MIN),
      division: z.string().trim().min(1).max(4),
    })
    .superRefine((input, ctx) => {
      if (!shape.test(input.email)) return;
      const parsed = fields(input.email);
      for (const key of ["branch", "admissionYear"] as const)
        if (input[key] !== parsed[key])
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "Must match your college address.",
          });
    });
  return { collegeEmailSchema, parsedCollegeEmail, loginSchema, signupSchema };
}
export const {
  collegeEmailSchema,
  parsedCollegeEmail,
  loginSchema,
  signupSchema,
} = emailSchemas();
export type Signup = z.infer<typeof signupSchema>;
export const roles = [
  "STUDENT",
  "ADMIN",
  "MAINTAINER",
  "MODERATOR",
  "COLLEGE_REP",
] as const;
export const visibility = [
  "COLLEGE",
  "BRANCH",
  "YEAR",
  "DIVISION",
  "COMMUNITY",
] as const;
export const codes = [
  "AUTH_INVALID",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION",
  "RATE_LIMITED",
  "CONFLICT",
] as const;
export const sections = [
  "feed",
  "communities",
  "personal",
  "gaming",
  "confessions",
  "corner",
  "tech-club",
  "leaderboards",
] as const;
export type UserDTO = {
  id: string;
  email: string;
  roles: string[];
  profile: Omit<Signup, "email" | "password"> & {
    bio: string | null;
    avatarUrl: string | null;
  };
  badges: string[];
};
