export const BRANCH_CODES = ["it", "ce", "ecs", "aids", "mca"] as const;
export type Branch = (typeof BRANCH_CODES)[number];
export const BRANCHES = {
  it: { duration: 4, level: "UG" },
  ce: { duration: 4, level: "UG" },
  ecs: { duration: 4, level: "UG" },
  aids: { duration: 4, level: "UG" },
  mca: { duration: 2, level: "PG" },
} as const;
export function duration(branch: string) {
  return Object.hasOwn(BRANCHES, branch)
    ? BRANCHES[branch as Branch].duration
    : null;
}
export const ADMISSION_YEAR_MIN = 2019;
export function currentAcademicYearStart(now = new Date()) {
  return now.getUTCFullYear() - Number(now.getUTCMonth() < 6);
}
export function academicYearFromAdmission(
  admissionYear: number,
  branch: string,
  now = new Date(),
) {
  const limit = duration(branch);
  if (!limit || !Number.isInteger(admissionYear)) return null;
  const year = currentAcademicYearStart(now) - admissionYear + 1;
  return year >= 1 && year <= limit ? year : null;
}
export const branchNames: Record<Branch, string> = {
  it: "Information Technology",
  ce: "Computer Engineering",
  ecs: "Electronics and Computer Science",
  aids: "Artificial Intelligence and Data Science",
  mca: "Master of Computer Applications",
};
