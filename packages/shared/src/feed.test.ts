import { it } from "node:test";
import assert from "node:assert/strict";
import * as f from "./feed";
const post = { body: "Campus", type: "TEXT", visibility: "COLLEGE" };
it("Feed inputs reject spoofed identity, private snapshots and invalid audiences", () => {
  for (const extra of [
    { authorId: "other" },
    { collegeId: "other" },
    { branch: "it" },
    { score: 5 },
    { communityId: "secret" },
    { visibility: "COMMUNITY" },
    { body: "   " },
  ])
    assert.equal(f.createPost.safeParse({ ...post, ...extra }).success, false);
  assert.equal(f.createPost.parse(post).isAnonymous, false);
});
it("poll, link, image and reaction validation", () => {
  for (const extra of [
    { type: "POLL" },
    { options: ["A", "B"] },
    { type: "POLL", options: ["A", " A "] },
    { type: "LINK", body: "javascript:alert(1)" },
    { type: "IMAGE", image: "data:image/svg+xml;base64,YQ==" },
  ])
    assert.equal(f.createPost.safeParse({ ...post, ...extra }).success, false);
  assert.equal(f.vote.safeParse({ value: 0 }).success, false);
  assert.equal(f.comment.safeParse({ body: " " }).success, false);
  assert.equal(f.poll.safeParse({ optionId: "" }).success, false);
  assert.equal(f.report.safeParse({ reason: "" }).success, false);
});
it("cursor and page size bounds", () => {
  assert.equal(f.query.parse({}).limit, 20);
  for (const input of [
    { limit: 51 },
    { limit: 0 },
    { cursor: "../" },
    { scope: "other" },
    { sort: "bad" },
  ])
    assert.equal(f.query.safeParse(input).success, false);
});
