import * as s from "@guild/shared/src/competition";
import * as repo from "../repositories/competition";
import { game } from "../repositories/gaming";
import { atomic, type Account } from "../repositories/users";
import { listAcceptedFriends } from "./friends";
import { bracket } from "./competitionBracket";
import { Denied } from "./auth";
const invalid = (message: string): never => {
  throw new Denied("VALIDATION", 400, message);
};
const forbidden = (): never => {
  throw new Denied("FORBIDDEN", 403);
};
const missing = (): never => {
  throw new Denied("NOT_FOUND", 404);
};
export function assertCanCreateCompetition(user: Account) {
  if (!user.roles.some((r) => r.role === "ADMIN" || r.role === "MAINTAINER"))
    forbidden();
}
export async function createCompetition(user: Account, input: s.Input) {
  assertCanCreateCompetition(user);
  const g = await game(input.gameKey);
  if (!g?.available) return invalid("Game unavailable");
  const ids = input.participantIds;
  if (
    new Set(ids).size !== ids.length ||
    (await repo.eligible(user.collegeId, ids)).length !== ids.length
  )
    invalid("Select distinct students from your college");
  if (input.scope === "FRIEND_GROUP") {
    const friends = new Set(await listAcceptedFriends(user.id));
    if (ids.some((id) => id !== user.id && !friends.has(id)))
      invalid("Select accepted friends");
  }
  const format =
    input.format ?? (ids.length === 3 ? "ROUND_ROBIN" : "SINGLE_ELIM");
  if (format === "ROUND_ROBIN" && ids.length !== 3)
    invalid("Round robin requires three players");
  return s.created.parse(
    await repo.create(
      user.collegeId,
      user.id,
      g.id,
      input,
      format,
      bracket(ids, format),
    ),
  );
}
export async function list(user: Account, q: s.Query) {
  return s.list.parse(await repo.list(user.collegeId, user.id, q));
}
export async function detail(user: Account, id: string) {
  const c = await repo.find(user.collegeId, id);
  if (!c || !repo.visible(c, user.id)) return missing();
  return s.detail.parse(repo.dto(c, user.id));
}
export function startCompetition(user: Account, id: string) {
  return atomic(async () => {
    if (!(await repo.find(user.collegeId, id))) return missing();
    await repo.lock(id);
    const c = await repo.find(user.collegeId, id);
    if (!c) return missing();
    if (
      c.createdById !== user.id &&
      !user.roles.some((r) => r.role === "ADMIN")
    )
      forbidden();
    if (c.status !== "OPEN") invalid("Competition already started");
    return s.started.parse(await repo.start(id));
  });
}
export async function search(user: Account, query: s.Search) {
  assertCanCreateCompetition(user);
  return s.player
    .array()
    .parse(
      await repo.search(
        user.collegeId,
        query,
        query.scope === "FRIEND_GROUP"
          ? [user.id, ...(await listAcceptedFriends(user.id))]
          : undefined,
      ),
    );
}
export const onCompetitionMatchComplete = repo.process;
