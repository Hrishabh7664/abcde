import { createPresence } from "./server";
if (!process.env.INTERNAL_SERVICE_TOKEN)
  throw Error("Configure INTERNAL_SERVICE_TOKEN");
const io = createPresence();
io.listen(Number(process.env.REALTIME_PORT ?? process.env.PORT ?? 4000));
for (const event of ["SIGTERM", "SIGINT"])
  process.once(event, async () => {
    await io.close();
  });
