import { it } from "node:test";
import assert from "node:assert/strict";
import { getOnlineUsers } from "../src/server/internal/realtime";

it("realtime presence gracefully returns null when realtime is unavailable", async () => {
  const onlineUsers = await getOnlineUsers(async () => {
    throw Error("unreachable");
  });
  assert.equal(onlineUsers, null);
});
