"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { navigation, sectionForPath, primaryMobile } from "../lib/sections";
import Feed from "../features/feed/Feed";
import { Community, Communities } from "../features/communities/Communities";
import CommunityFeed from "../features/feed/CommunityFeed";
import Confessions, { Daily } from "../features/confessions/Confessions";
import Card from "../features/feed/Card";
import Corner from "../features/corner/Corner";
import Thread from "../features/feed/Thread";
import dynamic from "next/dynamic";
const GamingLobby = dynamic(() => import("../features/gaming/Lobby"));
const Competitions = dynamic(() => import("../features/gaming/Competition"));
const GamingRoom = dynamic(() => import("../features/gaming/RoomView"));
const TechClub = dynamic(() => import("../features/tech-club/TechClub"));
import Profile from "../features/profile/Profile";
import Brand from "./Brand";
export default function AppShell({
  path,
  children,
  gamingUserId,
  gamingSocketUrl,
  gamingRoles = [],
}: {
  path: string;
  children?: ReactNode;
  gamingUserId?: string;
  gamingSocketUrl?: string;
  gamingRoles?: string[];
}) {
  const [error, setError] = useState(false);
  const active = path.split("/")[1];
  const title =
    navigation.find(([slug]) => slug === active)?.[1] ??
    (["u", "profile"].includes(active) ? "Student profile" : "Community");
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
      <nav aria-label="Sections" className="section-navigation">
        {navigation.map(([slug, label]) => (
          <Link
            key={slug}
            className={
              primaryMobile.some((p) => p === slug)
                ? "nav-primary"
                : "nav-extra"
            }
            href={"/" + slug}
            aria-current={
              (active === "c" ? "communities" : active) === slug
                ? "page"
                : undefined
            }
          >
            {label}
          </Link>
        ))}
        <details className="mobile-more" key={path}>
          <summary>More</summary>
          <div className="more-links">
            {navigation
              .filter(([slug]) => !primaryMobile.some((p) => p === slug))
              .map(([slug, label]) => (
                <Link key={slug} href={"/" + slug}>
                  {label}
                </Link>
              ))}
          </div>
        </details>
      </nav>
      <main>
        {error && <p role="alert">Sign-out failed. Try again.</p>}
        <p className="kicker">TSDCEM / Guild</p>
        {active !== "c" && <h1>{title}</h1>}
        {active === "communities" && <Communities />}
        {active === "c" && (
          <Community key={path} slug={path.split("/")[2]}>
            {(g) => <CommunityFeed group={g} />}
          </Community>
        )}
        {(active === "feed" || active === "confessions") && (
          <Daily key={path} />
        )}
        {active === "confessions" && (
          <Confessions
            card={(p, expanded) => (
              <Card
                key={p.id}
                initial={p}
                expanded={expanded}
                removed={() => {}}
              />
            )}
          />
        )}
        {active === "corner" && (
          <Corner
            thread={(id, added) => (
              <Thread path={"/" + id + "/comments"} added={added} />
            )}
          />
        )}
        {active === "tech-club" && <TechClub />}
        {["u", "profile"].includes(active) && (
          <Profile
            key={path}
            userId={active === "u" ? path.split("/")[2] : undefined}
            editing={active === "profile"}
          />
        )}
        {active === "feed" && <Feed />}
        {active === "gaming" &&
          (path.split("/")[2] === "competitions" && gamingUserId ? (
            <Competitions
              key={path}
              competitionId={path.split("/")[3]}
              userId={gamingUserId}
              isAdmin={gamingRoles.includes("ADMIN")}
              socketUrl={gamingSocketUrl}
            />
          ) : path.split("/").length === 4 && gamingUserId ? (
            <GamingRoom
              key={path}
              roomId={path.split("/")[3]}
              gameKey={path.split("/")[2]}
              userId={gamingUserId}
              socketUrl={gamingSocketUrl}
            />
          ) : (
            <GamingLobby
              canCreateCompetition={gamingRoles.some(
                (r) => r === "ADMIN" || r === "MAINTAINER",
              )}
            />
          ))}
        {children}
      </main>
    </div>
  );
}
