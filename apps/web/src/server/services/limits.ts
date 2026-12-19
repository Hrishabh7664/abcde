import { createHash } from "node:crypto";
import { Denied } from "./auth";

// One web instance through Phase 7. A new minute discards all old keys.
const shared = globalThis as typeof globalThis & {
  campusQuota?: { minute: number; counts: Map<string, number> };
};
export async function limit(identity: string, max: number) {
  const minute = Math.floor(Date.now() / 60000);
  if (shared.campusQuota?.minute !== minute)
    shared.campusQuota = { minute, counts: new Map() };
  const { counts } = shared.campusQuota;
  const key = createHash("sha256").update(identity).digest("hex");
  const next = (counts.get(key) ?? 0) + 1;
  if (next > max) throw new Denied("RATE_LIMITED", 429);
  counts.set(key, next);
}
