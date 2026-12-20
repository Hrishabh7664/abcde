import { it } from "node:test";
import assert from "node:assert/strict";
import * as c from "./corner";
it("Corner limits input to student question fields and college visibility", () => {
  const input = { title: " Library ", body: " Longer hours? " };
  assert.deepEqual(c.create.parse(input), {
    title: "Library",
    body: "Longer hours?",
    isAnonymous: false,
    type: "QUESTION",
    visibility: "COLLEGE",
  });
  for (const extra of [
    { body: " " },
    { title: "" },
    { type: "POLL" },
    { visibility: "BRANCH" },
    { isOfficial: true },
    { status: "RESOLVED" },
    { repUserId: "a" },
  ])
    assert.equal(c.create.safeParse({ ...input, ...extra }).success, false);
  assert.equal(c.reply.safeParse({ body: "   " }).success, false);
  assert.equal(c.query.safeParse({ status: "PENDING" }).success, false);
  assert.equal(
    c.change.safeParse({ status: "OPEN", resolvedAt: "today" }).success,
    false,
  );
});
