"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import * as s from "@guild/shared/src/gaming";
import { snapshot } from "@guild/shared/src/leaderboards";
import type { z } from "zod";
import Flair from "../../components/Flair";
import { api, errorMessage } from "./api";
import { CreateCompetition } from "./Competition";
const icons = {
  chess: "♞",
  "2d_tanks": "▰",
  slither: "〰",
  paperio: "▧",
  minimilitia: "✦",
} as const;
export default function Lobby({
  canCreateCompetition = false,
}: {
  canCreateCompetition?: boolean;
}) {
  const router = useRouter(),
    createDialog = useRef<HTMLDialogElement>(null),
    joinDialog = useRef<HTMLDialogElement>(null);
  const [games, setGames] = useState<z.infer<typeof s.games>>([]),
    [rooms, setRooms] = useState<z.infer<typeof s.roomList>>(),
    [history, setHistory] = useState<z.infer<typeof s.history>>(),
    [friends, setFriends] = useState<z.infer<typeof s.presence>>(),
    [board, setBoard] = useState<z.infer<typeof snapshot>>();
  const [stats, setStats] = useState<z.infer<typeof s.lobbyStats>>(),
    [statsFailed, setStatsFailed] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [loading, load] = useState(true),
    [revision, refresh] = useState(0);
  const [selected, select] = useState<z.infer<typeof s.gameKey>>("chess"),
    [visibility, scope] = useState<"PUBLIC" | "PRIVATE">("PUBLIC"),
    [capacity, setCapacity] = useState(2),
    [code, setCode] = useState("");
  const game = games.find((item) => item.key === selected);
  useEffect(() => {
    function readInvite() {
      const invite = s.code.safeParse(
        new URLSearchParams(location.hash.slice(1)).get("join"),
      );
      if (invite.success) {
        setCode(invite.data);
        if (!joinDialog.current?.open) joinDialog.current?.showModal();
      }
    }
    readInvite();
    window.addEventListener("hashchange", readInvite);
    return () => window.removeEventListener("hashchange", readInvite);
  }, []);
  useEffect(() => {
    let active = true;
    load(true);
    fail("");
    Promise.all([
      api(s.games, "games"),
      api(s.roomList, "rooms?visibility=PUBLIC"),
      api(s.history, "matches?limit=10"),
      api(s.presence, "presence"),
      api(snapshot, "leaderboard"),
    ])
      .then(([g, r, h, f, b]) => {
        if (active) {
          setGames(g);
          setRooms(r);
          setHistory(h);
          setFriends(f);
          setBoard(b);
        }
      })
      .catch((e) => {
        if (active) fail(errorMessage(e));
      })
      .finally(() => {
        if (active) load(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  useEffect(() => {
    let active = true;
    async function refreshStats() {
      try {
        const next = await api(s.lobbyStats, "lobby-stats");
        if (active) {
          setStats(next);
          setStatsFailed(false);
        }
      } catch {
        if (active) setStatsFailed(true);
      }
    }
    void refreshStats();
    const timer = setInterval(() => void refreshStats(), 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  function navigate(result: { roomId: string; gameKey: string }) {
    router.push("/gaming/" + result.gameKey + "/" + result.roomId);
  }
  async function action(
    work: () => Promise<{ roomId: string; gameKey: string }>,
  ) {
    wait(true);
    fail("");
    try {
      navigate(await work());
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  function open(
    key: "chess" | "2d_tanks" | "slither" | "paperio" | "minimilitia" = "chess",
  ) {
    const g = games.find((g) => g.key === key);
    if (!g?.available) return;
    select(key);
    setCapacity(g.minPlayers);
    scope("PUBLIC");
    fail("");
    createDialog.current?.showModal();
  }
  const ordered = [...games].sort(
    (a, b) =>
      s.gameKey.options.indexOf(a.key) - s.gameKey.options.indexOf(b.key),
  );
  return (
    <section className="quad gaming-lobby">
      <div className="line gaming-actions">
        <small>Find a match with your college.</small>
        <Link href="/gaming/competitions">Competitions</Link>
        {canCreateCompetition && <CreateCompetition games={games} />}
        <button
          className="solid"
          disabled={loading || busy}
          onClick={() => open()}
        >
          Create Room
        </button>
        <button
          onClick={() => {
            fail("");
            joinDialog.current?.showModal();
          }}
        >
          Join by Code
        </button>
        <button
          disabled={busy || loading}
          onClick={() =>
            action(() => api(s.quickResult, "rooms/chess/quick-match", "POST"))
          }
        >
          Quick Match
        </button>
      </div>
      <div className="line lobby-stats" aria-label="Gaming activity">
        <span title={statsFailed ? "Stats unavailable" : undefined}>
          <span aria-hidden>●</span> {stats?.onlineUsers ?? "—"} online
        </span>
        <span title={statsFailed ? "Stats unavailable" : undefined}>
          {stats
            ? Object.values(stats.games).reduce(
                (sum, item) => sum + item.playing,
                0,
              )
            : "—"}{" "}
          playing ·{" "}
          {stats
            ? Object.values(stats.games).reduce(
                (sum, item) => sum + item.rooms,
                0,
              )
            : "—"}{" "}
          rooms
        </span>
      </div>
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => refresh((n) => n + 1)}>Retry</button>
        </p>
      )}
      {loading && <p role="status">Loading games…</p>}
      <section className="game-grid" aria-label="Games">
        {ordered.map((g) => (
          <article key={g.key} className="paper game-card" data-game={g.key}>
            <div className="game-symbol" aria-hidden>
              {icons[g.key]}
            </div>
            <h2>{g.name}</h2>
            {g.available ? (
              <>
                <small>
                  {g.minPlayers}–{g.maxPlayers} players · {g.activePlayerCount}{" "}
                  in rooms
                </small>
                <small>
                  {stats
                    ? `${stats.games[g.key].playing} playing · ${stats.games[g.key].rooms} rooms`
                    : "—"}
                </small>
                <button
                  className="solid"
                  disabled={busy}
                  onClick={() => open(g.key)}
                >
                  Create Room
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    action(() =>
                      api(
                        s.quickResult,
                        "rooms/" + g.key + "/quick-match",
                        "POST",
                      ),
                    )
                  }
                >
                  Quick Match
                </button>
              </>
            ) : (
              <>
                <small>{g.comingSoon ? "Coming soon" : "Available soon"}</small>
                <small>—</small>
                <button
                  disabled
                  title={
                    g.comingSoon
                      ? "Coming soon — more games on the way"
                      : "Available soon"
                  }
                >
                  {g.comingSoon ? "Coming soon" : "Available soon"}
                </button>
              </>
            )}
          </article>
        ))}
      </section>
      <section className="paper">
        <div className="line">
          <h3>Active public rooms</h3>
          <button onClick={() => refresh((n) => n + 1)}>Refresh</button>
        </div>
        {rooms?.data.length
          ? rooms.data.map((r) => (
              <div className="line room-row" key={r.id}>
                <div>
                  <b>{r.gameName}</b>
                  <small>
                    {r.hostName}{" "}
                    <Flair
                      badges={
                        r.members.find((m) => m.userId === r.hostId)?.badges
                      }
                    />
                  </small>
                </div>
                <span>
                  {r.playerCount}/{r.capacity}
                </span>
                {r.status === "WAITING" && r.playerCount < r.capacity ? (
                  <Link href={"/gaming/" + r.gameKey + "/" + r.id}>Join</Link>
                ) : (
                  <small>
                    {r.status === "IN_PROGRESS" ? "In progress" : "Full"}
                  </small>
                )}
              </div>
            ))
          : rooms && <p>No public rooms yet</p>}
        {rooms?.nextCursor && (
          <button
            onClick={async () => {
              try {
                const next = await api(
                  s.roomList,
                  "rooms?visibility=PUBLIC&cursor=" + rooms.nextCursor,
                );
                setRooms({ ...next, data: [...rooms.data, ...next.data] });
              } catch (e) {
                fail(errorMessage(e));
              }
            }}
          >
            More rooms
          </button>
        )}
      </section>
      <section className="paper">
        <h3>Friends currently playing</h3>
        {friends?.length
          ? friends.map((f) => (
              <p key={f.userId}>
                {f.name} · {f.gameName}
              </p>
            ))
          : friends && <p>No friends online</p>}
      </section>
      <section className="paper">
        <h3>Recent matches</h3>
        {history?.data.length
          ? history.data.map((m) => (
              <div className="line room-row" key={m.id}>
                <b>{m.gameName}</b>
                <span>{m.result ?? m.status}</span>
                <span>{m.opponents.join(", ")}</span>
                <small>{new Date(m.startedAt).toLocaleString()}</small>
              </div>
            ))
          : history && <p>No matches yet</p>}
      </section>
      <section className="paper">
        <h3>Gaming leaderboard</h3>
        {board?.data.length
          ? board.data.slice(0, 5).map((row) => (
              <div className="line" key={row.userId}>
                <span>{row.rank}</span>
                <Link href={"/u/" + row.userId}>{row.name}</Link>
                <Flair badges={row.badges} />
                <strong>{row.value} wins</strong>
              </div>
            ))
          : board && <p>No gaming leaderboard yet</p>}
        <Link href="/leaderboards?tab=gaming">View rankings</Link>
      </section>
      <dialog ref={createDialog} aria-label="Create Room">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void action(() =>
              api(
                s.roomCreated,
                "rooms",
                "POST",
                s.createRoom.parse({ gameKey: selected, visibility, capacity }),
              ),
            );
          }}
        >
          <h2>Create Room</h2>
          <label>
            Game
            <select
              value={selected}
              onChange={(e) => {
                const key = s.gameKey.parse(e.target.value);
                select(key);
                setCapacity(games.find((g) => g.key === key)?.minPlayers ?? 2);
              }}
            >
              {ordered.map((g) => (
                <option key={g.key} value={g.key} disabled={!g.available}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Visibility
            <select
              value={visibility}
              onChange={(e) => scope(e.target.value as "PUBLIC" | "PRIVATE")}
            >
              <option value="PUBLIC">Public</option>
              <option value="PRIVATE">Private</option>
            </select>
          </label>
          <label>
            Capacity
            <input
              type="number"
              min={game?.minPlayers ?? 2}
              max={game?.maxPlayers ?? 2}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              required
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="line">
            <button type="button" onClick={() => createDialog.current?.close()}>
              Cancel
            </button>
            <button className="solid" disabled={busy}>
              Create
            </button>
          </div>
        </form>
      </dialog>
      <dialog ref={joinDialog} aria-label="Join by Code">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = s.code.safeParse(code);
            if (!parsed.success) {
              fail("Enter a six-character room code.");
              return;
            }
            void action(() =>
              api(s.roomCreated, "rooms/by-code/" + parsed.data, "POST"),
            );
          }}
        >
          <h2>Join by Code</h2>
          <label>
            Room code
            <input
              value={code}
              maxLength={6}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              required
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="line">
            <button type="button" onClick={() => joinDialog.current?.close()}>
              Cancel
            </button>
            <button disabled={busy} className="solid">
              Join room
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
