import { it } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { io } from "socket.io-client";
import { issue } from "@guild/shared/src/session";
import { createPresence } from "./server";
import { presenceRoute } from "./internal/presence.route";
it(
  "requires a current session, joins a private user room and rechecks presence",
  { timeout: 10000 },
  async (t) => {
    process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
    process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
    const access = await issue(
      { sub: "fixture", roles: ["STUDENT"], collegeId: "campus", ver: 0 },
      "access",
    );
    let id = "fixture";
    const server = createPresence(async () => id);
    const serviceToken = randomBytes(32).toString("hex");
    const http = createServer(presenceRoute(server, serviceToken));
    server.attach(http);
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    const address = http.address();
    assert.ok(address && typeof address !== "string");
    const url = "http://127.0.0.1:" + address.port;
    const bad = io(url, { reconnection: false });
    const good = io(url, {
      autoConnect: false,
      reconnection: false,
      extraHeaders: { cookie: "gu_at=" + access },
    });
    t.after(async () => {
      bad.close();
      good.close();
      await server.close();
    });
    await new Promise<void>((resolve) =>
      bad.once("connect_error", () => resolve()),
    );
    good.connect();
    await new Promise<void>((resolve) => good.once("connect", () => resolve()));
    const denied = await fetch(url + "/internal/presence");
    assert.equal(denied.status, 403);
    const wrongToken = await fetch(url + "/internal/presence", {
      headers: { "X-Service-Token": "wrong" },
    });
    assert.equal(wrongToken.status, 403);
    const online = await fetch(url + "/internal/presence", {
      headers: { "X-Service-Token": serviceToken },
    });
    assert.deepEqual(await online.json(), { onlineUsers: 1 });
    assert.equal(server.sockets.adapter.rooms.get("user:fixture")?.size, 1);
    assert.deepEqual(await good.timeout(3000).emitWithAck("presence:ping"), {
      online: true,
    });
    id = "revoked";
    good.emit("presence:ping");
    await new Promise<void>((resolve) =>
      good.once("disconnect", () => resolve()),
    );
  },
);
