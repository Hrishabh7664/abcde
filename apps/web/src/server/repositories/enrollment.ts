import type { Prisma, CommunityKind } from "@prisma/client";
import { branchNames, type Branch } from "@campus/shared/src/branches";

export function academicGroups(profile: {
  branch: string;
  admissionYear: number;
  division: string;
}) {
  const { branch, admissionYear: year, division } = profile;
  const cohort = year.toString();
  const code = branch.toUpperCase();
  const group = (kind: CommunityKind, key: string, name: string) => ({
    slug: "academic-" + key,
    name,
    kind,
    isAutoJoin: true,
    visibility: "PRIVATE" as const,
  });
  return [
    group("ACADEMIC", "campus", "Campus commons"),
    group("BRANCH", branch, branchNames[branch as Branch]),
    group("YEAR", cohort, "Class entering " + cohort),
    group(
      "DIVISION",
      branch + "-" + cohort + "-" + Buffer.from(division).toString("hex"),
      code + " · " + cohort + " · Division " + division,
    ),
  ];
}
export async function enroll(
  tx: Prisma.TransactionClient,
  collegeId: string,
  userId: string,
  profile: Parameters<typeof academicGroups>[0],
) {
  const groups = academicGroups(profile);
  await tx.community.createMany({
    data: groups.map((g) => ({ ...g, collegeId })),
    skipDuplicates: true,
  });
  const rows = await tx.community.findMany({
    where: {
      collegeId,
      visibility: "PRIVATE",
      isAutoJoin: true,
      slug: { in: groups.map((g) => g.slug) },
    },
    select: { id: true },
  });
  if (rows.length !== groups.length) throw Error("Academic slug collision");
  await tx.communityMember.createMany({
    data: rows.map((g) => ({ communityId: g.id, userId })),
    skipDuplicates: true,
  });
}
