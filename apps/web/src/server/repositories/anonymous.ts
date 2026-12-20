import { randomInt } from "node:crypto";
import { adjectives, nouns } from "@guild/shared/src/anonymous";
import { db, atomic } from "./users";
export function readableAlias() {
  return (
    adjectives[randomInt(adjectives.length)] +
    " " +
    nouns[randomInt(nouns.length)]
  );
}
export async function aliasFor(
  threadKey: string,
  authorId: string,
  anonymous: boolean,
  secret?: string,
) {
  if (!anonymous) return null;
  const key = { threadKey, authorId },
    where = { threadKey_authorId: key };
  const existing = await db().anonymousAlias.findUnique({ where });
  if (existing) return existing.id;
  // createMany skipDuplicates keeps the transaction usable on either unique-key collision.
  const base = secret ?? readableAlias();
  for (let attempt = 0; ; attempt++) {
    const displayName =
      attempt === 0
        ? base
        : attempt < 10 && !secret
          ? readableAlias()
          : base + " " + (attempt + 1);
    await db().anonymousAlias.createMany({
      data: [{ ...key, displayName }],
      skipDuplicates: true,
    });
    const row = await db().anonymousAlias.findUnique({ where });
    if (row) return row.id;
  }
}
export async function getSecret(collegeId: string, userId: string) {
  return (
    (
      await db().studentProfile.findFirst({
        where: { userId, user: { collegeId } },
        select: { secretName: true },
      })
    )?.secretName ?? null
  );
}
export function claim(
  collegeId: string,
  userId: string,
  secretName: string | null,
) {
  return atomic(async () => {
    await db()
      .$queryRaw`SELECT id FROM "College" WHERE id=${collegeId} FOR UPDATE`;
    if (secretName !== null) {
      const [conflict] = await db().$queryRaw<
        { nameConflict: boolean; claimConflict: boolean }[]
      >`
 SELECT EXISTS(SELECT 1 FROM "StudentProfile" p JOIN "User" u ON u.id=p."userId" WHERE u."collegeId"=${collegeId} AND lower(regexp_replace(p."fullName",'[[:space:]]','','g'))=lower(${secretName})) AS "nameConflict",
 EXISTS(SELECT 1 FROM "StudentProfile" p JOIN "User" u ON u.id=p."userId" WHERE u."collegeId"=${collegeId} AND p."userId"<>${userId} AND lower(p."secretName")=lower(${secretName})) AS "claimConflict"`;
      if (conflict.nameConflict) return "real-name";
      if (conflict.claimConflict) return "taken";
    }
    const result = await db().studentProfile.updateMany({
      where: { userId, user: { collegeId } },
      data: {
        secretName,
        secretNameCollegeId: secretName === null ? null : collegeId,
      },
    });
    return result.count ? "ok" : "missing";
  });
}
