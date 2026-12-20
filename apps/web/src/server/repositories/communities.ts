import { db } from "./users";
import { randomUUID } from "node:crypto";
import {
  slugBase,
  type Filter,
  type Details,
} from "@campus/shared/src/communities";
import type { Prisma } from "@prisma/client";
type Scope = { collegeId: string; id: string };
function visible(u: Scope, tab?: Filter["tab"]): Prisma.CommunityWhereInput {
  const member = { members: { some: { userId: u.id, leftAt: null } } };
  const publicGroup = { visibility: "PUBLIC" as const };
  return {
    collegeId: u.collegeId,
    ...(tab === "mine"
      ? member
      : tab === "discover"
        ? { ...publicGroup, NOT: member }
        : { OR: [publicGroup, member] }),
  };
}
function include(u: Scope) {
  return {
    members: { where: { userId: u.id, leftAt: null }, select: { role: true } },
    _count: { select: { members: { where: { leftAt: null } } } },
  } as const;
}
export function list(u: Scope, { tab, q, limit, cursor }: Filter) {
  return db().community.findMany({
    where: {
      ...visible(u, tab),
      ...(cursor ? { id: { gt: cursor } } : {}),
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    },
    include: include(u),
    orderBy: { id: "asc" },
    take: limit + 1,
  });
}
export function find(u: Scope, key: { id: string } | { slug: string }) {
  return db().community.findFirst({
    where: { ...visible(u), ...key },
    include: include(u),
  });
}
export async function create(u: Scope, { name, description }: Details) {
  const base = slugBase(name);
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = attempt ? base + "-" + randomUUID().slice(0, 10) : base;
    const result = await db().community.createMany({
      data: [
        {
          collegeId: u.collegeId,
          createdById: u.id,
          visibility: "PUBLIC",
          kind: "PUBLIC",
          slug,
          name,
          description,
        },
      ],
      skipDuplicates: true,
    });
    if (result.count) return find(u, { slug });
  }
  return null;
}
export async function join(u: Scope, communityId: string, owner: boolean) {
  const key = { userId: u.id, communityId };
  const role = owner ? "OWNER" : "MEMBER";
  await db().communityMember.createMany({
    data: [{ ...key, role }],
    skipDuplicates: true,
  });
  await db().communityMember.updateMany({
    where: { ...key, leftAt: { not: null } },
    data: { role, leftAt: null, joinedAt: new Date() },
  });
}
export function leave(u: Scope, communityId: string) {
  return db().communityMember.updateMany({
    where: { userId: u.id, communityId, leftAt: null },
    data: { leftAt: new Date() },
  });
}
export function edit(u: Scope, id: string, { name, description }: Details) {
  return db().community.updateMany({
    where: { id, collegeId: u.collegeId, createdById: u.id },
    data: { name, description },
  });
}
export async function remove(
  u: Scope,
  communityId: string,
  postId: string,
  reason: string,
) {
  const result = await db().post.updateMany({
    where: {
      id: postId,
      communityId,
      collegeId: u.collegeId,
      visibility: "COMMUNITY",
      community: {
        createdById: u.id,
        members: { some: { userId: u.id, leftAt: null } },
      },
      deletedAt: null,
    },
    data: { deletedAt: new Date(), status: "REMOVED" },
  });
  if (result.count)
    await db().auditLog.create({
      data: {
        collegeId: u.collegeId,
        actorId: u.id,
        targetId: postId,
        action: "REMOVE_COMMUNITY_POST: " + reason,
      },
    });
  return result.count;
}
