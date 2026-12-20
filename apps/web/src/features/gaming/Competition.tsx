"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { io } from "socket.io-client";
import type { z } from "zod";
import * as c from "@guild/shared/src/competition";
import * as g from "@guild/shared/src/gaming";
import Flair from "../../components/Flair";
import { errorMessage } from "./api";
async function request<T>(schema: z.ZodType<T>, path: string, body?: unknown) {
  const res = await fetch("/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error?.message ?? "Competition request failed");
  return schema.parse(data);
}
type Player = z.infer<typeof c.player>;
function Identity({ player }: { player: Player | null }) {
  return player ? (
    <span className="competition-identity">
      {player.avatarUrl ? (
        <Image
          unoptimized
          src={player.avatarUrl}
          width={32}
          height={32}
          alt=""
        />
      ) : (
        <span className="game-avatar">{player.name[0]}</span>
      )}
      <span>
        {player.name} <Flair badges={player.badges} />
      </span>
    </span>
  ) : (
    <span>To be decided</span>
  );
}
export function CreateCompetition({
  games,
}: {
  games: z.infer<typeof g.games>;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    router = useRouter();
  const [open, setOpen] = useState(false),
    [scope, setScope] = useState<"COLLEGE" | "FRIEND_GROUP">("COLLEGE"),
    [game, setGame] = useState<z.infer<typeof g.gameKey>>("chess"),
    [q, setQ] = useState(""),
    [people, setPeople] = useState<Player[]>([]),
    [selected, setSelected] = useState<Player[]>([]),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      request(
        c.player.array(),
        "users/search?" + new URLSearchParams({ scope, q: q.split("@")[0] }),
      )
        .then((rows) => {
          if (active) setPeople(rows);
        })
        .catch((e) => {
          if (active) fail(errorMessage(e));
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, q, scope]);
  function toggle(p: Player) {
    setSelected((previous) =>
      previous.some((x) => x.userId === p.userId)
        ? previous.filter((x) => x.userId !== p.userId)
        : [...previous, p],
    );
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    fail("");
    try {
      const result = await request(c.created, "competitions", {
        gameKey: game,
        scope,
        participantIds: selected.map((p) => p.userId),
      });
      dialog.current?.close();
      router.push("/gaming/competitions/" + result.competitionId);
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="solid"
        onClick={() => {
          setOpen(true);
          fail("");
          dialog.current?.showModal();
        }}
      >
        Create Competition
      </button>
      <dialog
        ref={dialog}
        aria-label="Create Competition"
        onClose={() => setOpen(false)}
      >
        <form onSubmit={create}>
          <h2>Create Competition</h2>
          <label>
            Game
            <select
              aria-label="Competition game"
              value={game}
              onChange={(e) => setGame(g.gameKey.parse(e.target.value))}
            >
              {games
                .filter((x) => x.available)
                .map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Scope
            <select
              aria-label="Competition scope"
              value={scope}
              onChange={(e) => {
                setScope(c.scope.parse(e.target.value));
                setSelected([]);
                setQ("");
              }}
            >
              <option value="COLLEGE">College</option>
              <option value="FRIEND_GROUP">Friend group</option>
            </select>
          </label>
          <label>
            Find students
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or email local part"
            />
          </label>
          <div className="competition-picker">
            {people.map((p) => (
              <label key={p.userId}>
                <input
                  type="checkbox"
                  checked={selected.some((x) => x.userId === p.userId)}
                  onChange={() => toggle(p)}
                />
                {p.name}
              </label>
            ))}
          </div>
          <div className="line competition-chips">
            {selected.map((p) => (
              <button
                key={p.userId}
                type="button"
                onClick={() => toggle(p)}
                aria-label={"Remove " + p.name}
              >
                {p.name} ×
              </button>
            ))}
          </div>
          <p>
            {selected.length} selected ·{" "}
            {selected.length === 3
              ? "Round robin"
              : selected.length === 2
                ? "Single match"
                : selected.length >= 4
                  ? "Single elimination + third place"
                  : "Choose at least two students"}
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="line">
            <button type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button className="solid" disabled={busy || selected.length < 2}>
              Create
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
export default function Competitions({
  competitionId,
  userId,
  isAdmin,
  socketUrl,
}: {
  competitionId?: string;
  userId: string;
  isAdmin: boolean;
  socketUrl?: string;
}) {
  const [tab, setTab] = useState<"mine" | "open" | "completed">("mine"),
    [listing, setList] = useState<z.infer<typeof c.list>>(),
    [details, setDetails] = useState<c.Detail>(),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (competitionId) return;
    let active = true;
    setList(undefined);
    request(c.list, "competitions?tab=" + tab)
      .then((v) => {
        if (active) setList(v);
      })
      .catch((e) => {
        if (active) fail(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [tab, competitionId]);
  useEffect(() => {
    if (!competitionId) return;
    let active = true;
    const refresh = () =>
      request(c.detail, "competitions/" + competitionId)
        .then((v) => {
          if (active) {
            setDetails(v);
            fail("");
          }
        })
        .catch((e) => {
          if (active) fail(errorMessage(e));
        });
    void refresh();
    const socket = io(socketUrl, {
      withCredentials: true,
      transports: ["websocket"],
    });
    const changed = (event: { competitionId?: string }) => {
      if (event.competitionId === competitionId) void refresh();
    };
    for (const event of [
      "competition:match_ready",
      "competition:updated",
      "competition:complete",
    ])
      socket.on(event, changed);
    const timer = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(timer);
      socket.disconnect();
    };
  }, [competitionId, socketUrl]);
  async function start() {
    if (!competitionId) return;
    setBusy(true);
    try {
      await request(c.started, "competitions/" + competitionId + "/start", {});
      setDetails(await request(c.detail, "competitions/" + competitionId));
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="quad">
      <div className="line">
        <Link href="/gaming">Gaming lobby</Link>
        {competitionId && <Link href="/gaming/competitions">Competitions</Link>}
      </div>
      {error && <p role="alert">{error}</p>}
      {!competitionId ? (
        <>
          <h2>Competitions</h2>
          <nav className="line" aria-label="Competition tabs">
            {(["mine", "open", "completed"] as const).map((t, i) => (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => {
                  fail("");
                  setTab(t);
                }}
              >
                {["My Competitions", "Open", "Completed"][i]}
              </button>
            ))}
          </nav>
          {listing?.data.length ? (
            listing.data.map((item) => (
              <Link
                className="paper competition-list-row"
                href={"/gaming/competitions/" + item.id}
                key={item.id}
              >
                <b>{item.gameName}</b>
                <span>
                  {item.scope.replace("_", " ")} · {item.status}
                </span>
                <span>
                  {item.participantCount} players · {item.hostName}
                </span>
                <small>{new Date(item.createdAt).toLocaleDateString()}</small>
              </Link>
            ))
          ) : listing ? (
            <p>No competitions yet.</p>
          ) : (
            <p>Loading competitions…</p>
          )}
          {listing?.nextCursor && (
            <button
              onClick={async () => {
                try {
                  const next = await request(
                    c.list,
                    "competitions?tab=" + tab + "&cursor=" + listing.nextCursor,
                  );
                  setList({ ...next, data: [...listing.data, ...next.data] });
                } catch (e) {
                  fail(errorMessage(e));
                }
              }}
            >
              More competitions
            </button>
          )}
        </>
      ) : details ? (
        <>
          <div className="paper">
            <h2>{details.gameName} competition</h2>
            <p>
              {details.scope.replace("_", " ")} · {details.hostName} ·{" "}
              {details.participantCount} players
            </p>
            <strong role="status">
              {details.status === "STARTED"
                ? "In progress"
                : details.status === "OPEN"
                  ? "Open"
                  : "Completed"}
            </strong>
            {details.status === "OPEN" &&
              (details.createdById === userId || isAdmin) && (
                <button className="solid" disabled={busy} onClick={start}>
                  Start Competition
                </button>
              )}
          </div>
          {details.placements.length > 0 && (
            <section className="competition-podium" aria-label="Placements">
              {details.placements.map((p) => (
                <article key={p.userId} className="paper" data-place={p.place}>
                  <strong>Place {p.place}</strong>
                  <Identity player={p.player} />
                </article>
              ))}
            </section>
          )}
          <div
            className={
              details.format === "ROUND_ROBIN"
                ? "competition-round-robin"
                : "competition-bracket"
            }
          >
            {[...new Set(details.matches.map((m) => m.round))].map((round) => (
              <section className="competition-round" key={round}>
                <h3>
                  {details.format === "ROUND_ROBIN"
                    ? "Round robin"
                    : "Round " + round}
                </h3>
                {details.matches
                  .filter((m) => m.round === round)
                  .map((m) => (
                    <article
                      className="paper competition-match"
                      key={m.competitionMatchId}
                      data-round={round}
                      data-slot={m.slot}
                      data-third={m.isThirdPlace}
                    >
                      <div className="line">
                        <b>
                          {m.isThirdPlace
                            ? "3rd place"
                            : details.format === "SINGLE_ELIM" &&
                                round ===
                                  Math.max(
                                    ...details.matches.map((x) => x.round),
                                  )
                              ? "Final"
                              : "Round " + round + " · Match " + m.slot}
                        </b>
                        <small>{m.matchStatus}</small>
                      </div>
                      {[
                        [m.playerA, m.scoreA],
                        [m.playerB, m.scoreB],
                      ].map(([p, score], i) => (
                        <div
                          key={i}
                          className="line competition-player"
                          data-winner={
                            typeof p === "object" &&
                            p !== null &&
                            "userId" in p &&
                            p.userId === m.winnerId
                          }
                        >
                          <Identity player={p as Player | null} />
                          {m.matchStatus === "COMPLETED" &&
                            typeof score === "number" && <b>{score}</b>}
                        </div>
                      ))}
                      {m.winnerId && (
                        <small>
                          Winner:{" "}
                          {m.playerA?.userId === m.winnerId
                            ? m.playerA.name
                            : m.playerB?.name}
                        </small>
                      )}
                      {details.status === "STARTED" &&
                        m.roomId &&
                        m.matchStatus !== "COMPLETED" && (
                          <Link
                            className="solid"
                            href={"/gaming/" + details.gameKey + "/" + m.roomId}
                          >
                            Play Match
                          </Link>
                        )}
                    </article>
                  ))}
              </section>
            ))}
          </div>
        </>
      ) : (
        <p>Loading bracket…</p>
      )}
    </section>
  );
}
