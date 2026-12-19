import { Server } from "socket.io";
import { verify } from "@campus/shared/src/session";
export async function webSession(access: string) {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) throw Error("Missing service token");
  const response = await fetch(
    new URL(
      "/api/internal/session",
      process.env.WEB_URL ?? "http://localhost:3000",
    ),
    {
      method: "POST",
      headers: { authorization: "Bearer " + token, cookie: "access=" + access },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) throw Error("Invalid session");
  return ((await response.json()) as { id: string }).id;
}
export function createPresence(check = webSession) {
  const origin = process.env.WEB_URL ?? "http://localhost:3000";
  const io = new Server({
    cors: { origin, credentials: true },
    allowRequest: (req, done) =>
      done(null, !req.headers.origin || req.headers.origin === origin),
  });
  io.use(async (socket, next) => {
    try {
      const access =
        socket.handshake.headers.cookie?.match(
          /(?:^|;\s*)access=([^;]+)/,
        )?.[1] ?? "";
      const actor = await verify(access, "access");
      if ((await check(access)) !== actor.sub) throw Error();
      socket.data.userId = actor.sub;
      socket.data.access = access;
      next();
    } catch {
      next(Error("AUTH_INVALID"));
    }
  });
  io.on("connection", (socket) => {
    void socket.join("user:" + socket.data.userId);
    socket.on("presence:ping", async (ack: unknown) => {
      try {
        const actor = await verify(socket.data.access, "access");
        if ((await check(socket.data.access)) !== actor.sub) throw Error();
        if (typeof ack === "function") ack({ online: true });
      } catch {
        socket.disconnect(true);
      }
    });
  });
  return io;
}
