import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Server } from "socket.io";

export function presenceRoute(io: Server, expectedToken: string) {
  return (request: IncomingMessage, response: ServerResponse) => {
    if (request.method !== "GET" || request.url !== "/internal/presence") {
      response.writeHead(404).end();
      return;
    }
    const value = request.headers["x-service-token"];
    const supplied = Buffer.from(
      Array.isArray(value) ? (value[0] ?? "") : (value ?? ""),
    );
    const expected = Buffer.from(expectedToken);
    if (
      !expectedToken ||
      expected.length < 32 ||
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      response.writeHead(403, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "forbidden" }));
      return;
    }
    const onlineUsers = [...io.sockets.sockets.values()].filter(
      (socket) => typeof socket.data.userId === "string",
    ).length;
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ onlineUsers }));
  };
}
