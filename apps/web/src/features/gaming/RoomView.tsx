"use client";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import Link from "next/link";
import Image from "next/image";
import * as s from "@guild/shared/src/gaming";
import type { z } from "zod";
import Flair from "../../components/Flair";
import ChessBoard from "./ChessBoard";
import { api, errorMessage } from "./api";
import { useRouter } from "next/navigation";
type Ack = { ok: true; data: unknown } | { ok: false; error: string };
export default function RoomView({
  roomId,
  gameKey,
  userId,
  socketUrl,
}: {
  roomId: string;
  gameKey: string;
  userId: string;
  socketUrl?: string;
}) {
  const router = useRouter(),
    socket = useRef<Socket | null>(null);
  const [room, setRoom] = useState<s.Room>(),
    [state, setState] = useState<s.MatchState>(),
    [result, setResult] = useState<s.Result>(),
    [online, setOnline] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [busy, wait] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    fail("");
    api(s.room, "rooms/" + roomId)
      .then((initial) => {
        if (!active) return;
        if (initial.gameKey !== gameKey) {
          fail("Room not found.");
          return;
        }
        setRoom(initial);
        if (initial.status === "CLOSED") return;
        const client = io(socketUrl, {
          withCredentials: true,
          transports: ["websocket"],
        });
        socket.current = client;
        client.on("connect", () => {
          client
            .timeout(10000)
            .emit("room:join", { roomId }, (err: Error | null, ack: Ack) => {
              if (!active) return;
              if (err || !ack?.ok) {
                fail(
                  err
                    ? "Connection timed out"
                    : ((!ack?.ok ? ack?.error : undefined) ?? "Join failed"),
                );
                return;
              }
              setRoom(s.room.parse(ack.data));
              setOnline(true);
              fail("");
            });
        });
        client.on("connect_error", () => {
          if (active) {
            setOnline(false);
            fail("Unable to connect to realtime. Retry.");
          }
        });
        client.on("disconnect", () => {
          if (active) {
            setOnline(false);
            notify("Reconnecting…");
          }
        });
        client.on("room:state", (raw) => {
          const parsed = s.room.safeParse(raw);
          if (active && parsed.success && parsed.data.id === roomId)
            setRoom(parsed.data);
        });
        client.on("match:state", (raw) => {
          const parsed = s.matchState.safeParse(raw);
          if (active && parsed.success && parsed.data.roomId === roomId) {
            setState(parsed.data);
            notify("");
          }
        });
        client.on("match:end", (raw) => {
          const parsed = s.result.safeParse(raw);
          if (active && parsed.success && parsed.data.roomId === roomId) {
            setResult(parsed.data);
            notify("");
          }
        });
        client.on("match:pending", () => notify("Saving result. Retrying…"));
        client.on("room:disconnected", ({ userId: id }: { userId: string }) => {
          if (id !== userId)
            notify("Opponent disconnected. Waiting up to 30 seconds…");
        });
        client.on("room:reconnected", () => notify(""));
      })
      .catch((e) => {
        if (active) fail(errorMessage(e));
      });
    return () => {
      active = false;
      socket.current?.disconnect();
      socket.current = null;
    };
  }, [roomId, gameKey, socketUrl, userId, retry]);
  function send<T>(event: string, body: unknown, shape?: z.ZodType<T>) {
    return new Promise<T | unknown>((resolve, reject) => {
      if (!socket.current?.connected) {
        reject(Error("Socket unavailable"));
        return;
      }
      socket.current
        .timeout(10000)
        .emit(event, body, (err: Error | null, ack: Ack) => {
          if (err || !ack?.ok) {
            reject(
              Error(
                err
                  ? "Request timed out"
                  : ((!ack?.ok ? ack?.error : undefined) ?? "Request failed"),
              ),
            );
            return;
          }
          try {
            resolve(shape ? shape.parse(ack.data) : ack.data);
          } catch (e) {
            reject(e);
          }
        });
    });
  }
  async function action(work: () => Promise<unknown>) {
    wait(true);
    fail("");
    try {
      await work();
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied");
    } catch {
      notify(text);
    }
  }
  const persisted = room?.outcome?.participants.find(
    (p) => p.userId === userId,
  );
  const won = result
    ? result.result.winners.includes(userId)
    : persisted?.result === "WIN";
  const draw = result
    ? result.result.draws.includes(userId)
    : persisted?.result === "DRAW";
  const terminal = !!result || room?.status === "CLOSED";
  const me = room?.members.find((m) => m.userId === userId);
  return (
    <section className="quad gaming-room">
      <Link href="/gaming">← Gaming lobby</Link>
      {room?.isCompetitionMatch && (
        <Link href="/gaming/competitions">Competitions</Link>
      )}
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => setRetry((n) => n + 1)}>Retry</button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!room && !error && <p role="status">Loading room…</p>}
      {room && (
        <>
          <div className="paper">
            <h2>
              {room.isCompetitionMatch
                ? "Competition Match: Round " +
                  (room.competitionRound ?? "—") +
                  " · Match " +
                  (room.competitionSlot ?? "—")
                : room.gameName}
            </h2>
            <small>
              {room.visibility.toLowerCase()} room · {room.playerCount}/
              {room.capacity} players
            </small>
            {room.code && (
              <div className="line">
                <strong aria-label="Room code" className="room-code">
                  {room.code}
                </strong>
                <button onClick={() => copy(room.code!)}>Copy code</button>
              </div>
            )}
            {!terminal && !room.isCompetitionMatch && (
              <button
                onClick={() =>
                  copy(
                    room.code
                      ? location.origin + "/gaming#join=" + room.code
                      : location.href,
                  )
                }
              >
                Copy invite link
              </button>
            )}
          </div>
          {terminal ? (
            <div className="paper result-card">
              <h2>
                {room.interrupted
                  ? "This match was interrupted"
                  : room.outcome?.status === "ABANDONED" ||
                      result?.reason === "abandoned"
                    ? "Match abandoned"
                    : result || persisted?.result
                      ? draw
                        ? "Draw"
                        : won
                          ? "You won"
                          : "You lost"
                      : "Room closed"}
              </h2>
              {result?.reason === "forfeit" && (
                <p>
                  {won ? "Opponent forfeited — you win" : "Match forfeited"}
                </p>
              )}
              {result && (
                <p>Final score: {result.result.scores[userId] ?? 0}</p>
              )}
              {persisted?.result && !result && (
                <p>Final score: {persisted.score}</p>
              )}
              <Link
                href={
                  room.competitionId
                    ? "/gaming/competitions/" + room.competitionId
                    : "/gaming"
                }
                className="solid"
              >
                {room.competitionId ? "Back to Bracket" : "Back to Lobby"}
              </Link>
            </div>
          ) : state ? (
            <>
              <ChessBoard
                state={state.state}
                userId={userId}
                disabled={!online || busy}
                move={(intent) =>
                  action(() => send("match:intent", { roomId, intent }))
                }
              />
              <button
                disabled={!online || busy}
                onClick={() =>
                  action(async () => {
                    await send("room:leave", { roomId });
                    router.push(
                      room.competitionId
                        ? "/gaming/competitions/" + room.competitionId
                        : "/gaming",
                    );
                  })
                }
              >
                Leave match (forfeit)
              </button>
            </>
          ) : room.isCompetitionMatch ? (
            <div className="paper">
              <p role="status">
                {room.competitionStatus === "OPEN"
                  ? "Competition has not started"
                  : "Your match is ready. Waiting for opponent..."}
              </p>
              <Link href={"/gaming/competitions/" + room.competitionId}>
                Back to Bracket
              </Link>
            </div>
          ) : (
            <div className="paper">
              <h3>Players</h3>
              {room.members.map((m) => (
                <div key={m.userId} className="line member-row">
                  {m.avatarUrl ? (
                    <Image
                      unoptimized
                      src={m.avatarUrl}
                      width={40}
                      height={40}
                      alt=""
                    />
                  ) : (
                    <span className="game-avatar">{m.name[0]}</span>
                  )}
                  <span>
                    {m.name} {m.userId === room.hostId && "· Host"}{" "}
                    <Flair badges={m.badges} />
                  </span>
                  <b>{m.ready ? "Ready" : "Not ready"}</b>
                </div>
              ))}
              <div className="line">
                <button
                  disabled={!online || busy || !me}
                  onClick={() =>
                    action(() =>
                      send("room:ready", { roomId, ready: !me?.ready }),
                    )
                  }
                >
                  {me?.ready ? "Not ready" : "Ready"}
                </button>
                {room.hostId === userId ? (
                  <button
                    className="solid"
                    disabled={
                      !online ||
                      busy ||
                      room.members.length !== 2 ||
                      room.members.some((m) => !m.ready)
                    }
                    onClick={() => action(() => send("room:start", { roomId }))}
                  >
                    Start Match
                  </button>
                ) : (
                  <small>Waiting for host to start…</small>
                )}
                <button
                  disabled={!online || busy}
                  onClick={() =>
                    action(async () => {
                      await send("room:leave", { roomId });
                      router.push("/gaming");
                    })
                  }
                >
                  Leave Room
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
