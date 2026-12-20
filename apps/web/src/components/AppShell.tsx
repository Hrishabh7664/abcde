"use client";
import Link from "next/link";
import { useState } from "react";
import { navigation, sectionForPath } from "../lib/sections";
import Feed from "../features/feed/Feed";
import Brand from "./Brand";
export default function AppShell({ path }: { path: string }) {
  const [error, setError] = useState(false);
  const active = path.split("/")[1];
  const title =
    navigation.find(([slug]) => slug === active)?.[1] ??
    (active === "u" ? "Student profile" : "Community");
  async function logout() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (response.ok) {
        window.location.replace("/login");
        return;
      }
    } catch {}
    setError(true);
  }
  return (
    <div className="shell" data-section={sectionForPath(path)}>
      <header>
        <Brand />
        <button onClick={logout}>Sign out ↗</button>
      </header>
      <nav aria-label="Sections">
        {navigation.map(([slug, label]) => (
          <Link
            key={slug}
            href={"/" + slug}
            aria-current={active === slug ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <main>
        {error && <p role="alert">Sign-out failed. Try again.</p>}
        <p className="kicker">TSDCEM / CampusHub</p>
        <h1>{title}</h1>
        {active === "feed" && <Feed />}
      </main>
    </div>
  );
}
