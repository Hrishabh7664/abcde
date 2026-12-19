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
    (path.length === 3 && first === "gaming")
  ))
    notFound();
  const jar = await cookies();
  const user = await authorize(jar.get("access")?.value ?? "").catch(
    () => null,
  );
  if (!user) redirect("/login");
  return <AppShell path={"/" + path.join("/")} />;
}
