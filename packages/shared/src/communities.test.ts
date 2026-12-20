import { it } from "node:test";
import assert from "node:assert/strict";
import { slugBase, createGroup } from "./communities";
it("restricts creation to public groups and reserves academic slugs", () => {
  const input = { name: "Café & Music", description: "", visibility: "PUBLIC" };
  assert.equal(slugBase(input.name), "cafe-music");
  assert.equal(slugBase("Academic Campus"), "group-academic-campus");
  assert.ok(createGroup.safeParse(input).success);
  for (const extra of [
    { visibility: "PRIVATE" },
    { createdById: "other" },
    { name: " " },
  ])
    assert.equal(createGroup.safeParse({ ...input, ...extra }).success, false);
});
