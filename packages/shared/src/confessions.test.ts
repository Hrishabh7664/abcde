import { it } from "node:test";
import assert from "node:assert/strict";
import { input, reason } from "./confessions";
it("confessions accept only nonempty text, lookup requires a reason", () => {
  assert.equal(input.parse({ body: " Words " }).body, "Words");
  for (const extra of [
    { body: " " },
    { image: "photo" },
    { authorId: "someone" },
    { isAnonymous: false },
    { communityId: "other" },
  ])
    assert.ok(!input.safeParse({ body: "Words", ...extra }).success);
  assert.ok(!reason.safeParse({ reason: " " }).success);
});
