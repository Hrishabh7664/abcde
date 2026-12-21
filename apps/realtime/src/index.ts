import { createServer } from "node:http";
import { createPresence } from "./server";
import { attachGaming } from "./gaming";
import { internalFetch } from "./internal";
import { presenceRoute } from "./internal/presence.route";
if (!process.env.INTERNAL_SERVICE_TOKEN)
  throw Error("Configure INTERNAL_SERVICE_TOKEN");
const io = createPresence();
attachGaming(io);
const http = createServer(
  presenceRoute(io, process.env.INTERNAL_SERVICE_TOKEN ?? ""),
);
io.attach(http);
async function start() {
  for (;;) {
    try {
      await internalFetch("/api/internal/gaming/recover", {});
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  http.listen(Number(process.env.REALTIME_PORT ?? process.env.PORT ?? 4000));
}
void start();
for (const event of ["SIGTERM", "SIGINT"])
  process.once(event, async () => {
    await io.close();
  });
