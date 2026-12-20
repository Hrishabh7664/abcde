import { flairs } from "../repositories/profile";
import { forPost } from "./anonymous";
import { randomUUID } from "node:crypto";
import type { Post } from "@prisma/client";
import type { z } from "zod";
import { academicYearFromAdmission } from "@guild/shared/src/branches";
import * as f from "@guild/shared/src/feed";
import * as repo from "../repositories/feed";
import type { Viewer } from "../repositories/feed";
import type { Account } from "../repositories/users";
import { list as directory } from "./communities";
import { Denied } from "./auth";
import * as media from "./media";

export async function audience(user: Account) {
  const p = user.profile;
  const academicYear =
    p && academicYearFromAdmission(p.admissionYear, p.branch);
  if (!p || !academicYear) throw new Denied("FORBIDDEN", 403);
  const communities = await repo.memberships(user.id, user.collegeId);
  return {
    communities,
    viewer: {
      userId: user.id,
      collegeId: user.collegeId,
      academicYear,
      branch: p.branch,
      division: p.division,
      groups: communities.map((c) => c.id),
    },
  };
}
export function canView(u: Viewer, p: Post) {
  if (u.collegeId !== p.collegeId || p.status !== "ACTIVE" || p.deletedAt)
    return false;
  const branch = p.branch === u.branch,
    year = p.academicYear === u.academicYear;
  switch (p.visibility) {
    case "COLLEGE":
      return true;
    case "YEAR":
      return year;
    case "BRANCH":
      return branch;
    case "DIVISION":
      return year && branch && p.division === u.division;
    case "COMMUNITY":
      return !!p.communityId && u.groups.includes(p.communityId);
  }
}
type Row = Awaited<ReturnType<typeof repo.hydrate>>[number];
type CommentRow = Awaited<ReturnType<typeof repo.comments>>[number];
function base(p: Row | CommentRow) {
  const { id, body, isAnonymous, score } = p;
  const author = isAnonymous
    ? { anonymous: true, name: p.alias?.displayName ?? "Anonymous" }
    : {
        anonymous: false,
        name: p.author.profile?.fullName ?? "Student",
        id: p.authorId,
        badges: flairs(p.author),
      };
  return {
    id,
    body,
    isAnonymous,
    score,
    author,
    createdAt: p.createdAt.toISOString(),
  };
}
export function toPublicComment(p: CommentRow) {
  return f.publicComment.parse({
    ...base(p),
    parentId: p.parentId,
    helpfulCount: p._count.helpfulMarks,
    isHelpfulByMe: p.helpfulMarks.length > 0,
  });
}
export function toPublicPost(p: Row, u: Viewer) {
  if (!p || !canView(u, p)) throw new Denied("NOT_FOUND", 404);
  const { type, title, visibility, communityId, myVote, commentCount } = p;
  return f.publicPost.parse({
    ...base(p),
    type,
    title,
    visibility,
    communityId,
    commentCount,
    myVote,
    bookmarked: !!p.bookmarks.length,
    image: type === "IMAGE" ? media.imageUrl(p.id, u.userId) : null,
    options: p.options.map((o) => ({
      id: o.id,
      label: o.label,
      count: o._count.votes,
      chosen: !!o.votes.length,
    })),
  });
}
function paginate<T extends { id: string }>(rows: T[], limit: number) {
  const data = rows.slice(0, limit);
  return { data, nextCursor: rows.length > limit ? data[limit - 1].id : null };
}
export async function list(user: Account, q: f.Query, communityId?: string) {
  const { viewer, communities } = await audience(user);
  if (communityId && !viewer.groups.includes(communityId))
    throw new Denied("NOT_FOUND", 404);
  const { data, nextCursor } = paginate(
    await repo.ranked(viewer, q, communityId),
    q.limit,
  );
  const posts = await repo.hydrate(
    viewer,
    data.map((p) => p.id),
  );
  const people = q.q ? await repo.people(user.collegeId, q.q) : [];
  return f.feed.parse({
    data: posts.map((p) => toPublicPost(p, viewer)),
    nextCursor,
    communities: q.q
      ? (await directory(user, { q: q.q, limit: 20 })).data
      : communities,
    people: people.map((p) => ({ id: p.userId, name: p.fullName })),
  });
}
const view = async (u: Viewer, id: string) =>
  toPublicPost((await repo.hydrate(u, [id]))[0], u);
export async function publish(user: Account, input: f.Draft) {
  const { viewer } = await audience(user);
  if (input.communityId && !viewer.groups.includes(input.communityId))
    throw new Denied("FORBIDDEN", 403);
  const id = randomUUID();
  const bytes = input.image ? await media.prepare(id, input.image) : undefined;
  return repo.atomic(async () => {
    if (
      input.communityId &&
      !(await repo.lockMembership(viewer, input.communityId))
    )
      throw new Denied("FORBIDDEN", 403);
    await repo.publish(
      viewer,
      id,
      input,
      bytes,
      await forPost(user, input.useSecretName),
    );
    return view(viewer, id);
  });
}
export async function scoped<T>(
  user: Account,
  id: string,
  lock: boolean,
  action: (u: Viewer, row: Post) => Promise<T>,
) {
  return repo.atomic(async () => {
    const { viewer } = await audience(user);
    const row = await repo.visible(viewer, id, lock);
    if (!row || !canView(viewer, row)) throw new Denied("NOT_FOUND", 404);
    if (
      lock &&
      row.communityId &&
      !(await repo.lockMembership(viewer, row.communityId))
    )
      throw new Denied("NOT_FOUND", 404);
    return action(viewer, row);
  });
}
export const detail = (user: Account, id: string) =>
  scoped(user, id, false, (u) => view(u, id));
export const comments = (
  user: Account,
  id: string,
  q: z.infer<typeof f.page>,
) =>
  scoped(user, id, false, async () => {
    const { data, nextCursor } = paginate(
      await repo.comments(id, q.limit, q.cursor, user.id),
      q.limit,
    );
    return f.thread.parse({ data: data.map(toPublicComment), nextCursor });
  });
export const reply = (
  user: Account,
  id: string,
  input: z.infer<typeof f.comment>,
  confessionOnly = false,
) =>
  scoped(user, id, true, async (_, post) => {
    if (confessionOnly && post.type !== "CONFESSION")
      throw new Denied("NOT_FOUND", 404);
    const row = await repo.reply(
      id,
      user.id,
      post.type === "CONFESSION" ? { ...input, isAnonymous: true } : input,
    );
    if (!row) throw new Denied("VALIDATION", 400);
    return toPublicComment(row);
  });
export const vote = (
  user: Account,
  id: string,
  { value }: z.infer<typeof f.vote>,
) =>
  scoped(user, id, true, async (u) => {
    await repo.vote(user.id, id, value);
    return view(u, id);
  });
export const choose = (
  user: Account,
  id: string,
  { optionId }: z.infer<typeof f.poll>,
) =>
  scoped(user, id, true, async (u) => {
    const result = await repo.choose(user.id, id, optionId);
    if (result === "invalid") throw new Denied("VALIDATION", 400);
    if (result === "duplicate") throw new Denied("CONFLICT", 409);
    return view(u, id);
  });
export const bookmark = (user: Account, id: string, save: boolean) =>
  scoped(user, id, true, async (u) => {
    await repo.bookmark(user.id, id, save);
    return view(u, id);
  });
export const report = (
  user: Account,
  id: string,
  { reason, note }: z.infer<typeof f.report>,
) =>
  scoped(user, id, true, async (u) => {
    await repo.report(u, id, reason, note);
    return f.ok.parse({ ok: true });
  });
export async function image(
  user: Account,
  id: string,
  { expires, sig }: z.infer<typeof f.signed>,
) {
  media.verifyImage(id, user.id, expires, sig);
  const row = await scoped(user, id, false, () => repo.attachment(id));
  if (!row) throw new Denied("NOT_FOUND", 404);
  return row.bytes ?? media.download(id);
}
export async function confess(
  user: Account,
  body: string,
  useSecretName?: boolean,
) {
  const { viewer } = await audience(user);
  const id = randomUUID();
  return repo.atomic(async () => {
    await repo.publish(
      viewer,
      id,
      {
        type: "CONFESSION",
        body,
        visibility: "COLLEGE",
        isAnonymous: true,
      },
      undefined,
      await forPost(user, useSecretName),
    );
    return view(viewer, id);
  });
}
export async function confession(user: Account, id: string) {
  const post = await detail(user, id);
  if (post.type !== "CONFESSION") throw new Denied("NOT_FOUND", 404);
  return post;
}
export async function confessions(
  user: Account,
  q: { limit: number; sort: "top" | "recent"; cursor?: string },
  day?: Date,
) {
  const { viewer } = await audience(user);
  const { data, nextCursor } = paginate(
    await repo.confessions(user.collegeId, q.sort, q.limit + 1, q.cursor, day),
    q.limit,
  );
  const posts = await repo.hydrate(
    viewer,
    data.map((p) => p.id),
  );
  return { data: posts.map((p) => toPublicPost(p, viewer)), nextCursor };
}
