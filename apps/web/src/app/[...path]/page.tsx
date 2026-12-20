import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { authorize } from "../../server/services/auth";
import { navigation } from "../../lib/sections";
import AppShell from "../../components/AppShell";
export default async function Page({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  const [first] = path;
  if (!(
    (path.length === 1 && navigation.some(([key]) => key === first)) ||
    (path.length === 2 && ["c", "u"].includes(first)) ||
    (path.length === 2 && first === "gaming" && path[1] === "competitions") ||
    (path.length === 3 && first === "gaming")
  ))
    notFound();
  const jar = await cookies();
  const user = await authorize(jar.get("gu_at")?.value ?? "").catch(() => null);
  if (!user) redirect("/login");
  return (
    <AppShell
      path={"/" + path.join("/")}
      gamingUserId={user.current.sub}
      gamingRoles={user.current.roles}
      gamingSocketUrl={
        process.env.REALTIME_PUBLIC_URL ||
        (process.env.NODE_ENV !== "production"
          ? "http://localhost:" + (process.env.REALTIME_PORT ?? "4000")
          : undefined)
      }
    />
  );
}
