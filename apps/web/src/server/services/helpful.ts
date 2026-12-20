import type { Account } from "../repositories/users";
import * as repo from "../repositories/helpful";
import { scoped } from "./feed";
import { Denied } from "./auth";
export class SelfHelpful extends Error {}
export async function change(
  user: Account,
  id: string,
  method: "GET" | "POST" | "DELETE",
) {
  const parent = await repo.parent(user.collegeId, id);
  if (!parent) throw new Denied("NOT_FOUND", 404);
  return scoped(user, parent.postId, method !== "GET", async () => {
    const row = await repo.lockComment(parent.postId, id);
    if (!row) throw new Denied("NOT_FOUND", 404);
    if (method === "POST") {
      if (row.authorId === user.id) throw new SelfHelpful();
      return repo.add(user.id, id);
    }
    if (method === "DELETE" && !(await repo.remove(user.id, id))) return null;
    return repo.state(user.id, id);
  });
}
