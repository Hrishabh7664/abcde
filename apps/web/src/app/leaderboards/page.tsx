import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppShell from "../../components/AppShell";
import Board, { type Tab } from "../../features/leaderboards/Board";
import { authorize } from "../../server/services/auth";
import { read } from "../../server/services/leaderboards";
const boards = {
  academic: "ACADEMIC_ALL_TIME",
  community: "COMMUNITY_ALL_TIME",
  gaming: "GAMING_OVERALL_ALL_TIME",
} as const;
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const jar = await cookies();
  const session = await authorize(jar.get("gu_at")?.value ?? "").catch(
    () => null,
  );
  if (!session) redirect("/login");
  const { tab: requested } = await searchParams;
  const tab: Tab =
    requested === "gaming" || requested === "community"
      ? requested
      : "academic";
  const data = await read(session.user, boards[tab]).catch(() => null);
  return (
    <AppShell path="/leaderboards">
      <Board tab={tab} rows={data?.data ?? []} error={!data} />
    </AppShell>
  );
}
