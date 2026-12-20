import { createPresence } from "./server";
import { attachGaming } from "./gaming";
import { internalFetch } from "./internal";
if (!process.env.INTERNAL_SERVICE_TOKEN)
  throw Error("Configure INTERNAL_SERVICE_TOKEN");
const io = createPresence();
attachGaming(io);
async function start() {
  for (;;) {
    try {
      await internalFetch("/api/internal/gaming/recover", {});
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  io.listen(Number(process.env.REALTIME_PORT ?? process.env.PORT ?? 4000));
}
void start();
for (const event of ["SIGTERM", "SIGINT"])
  process.once(event, async () => {
    await io.close();
  });
