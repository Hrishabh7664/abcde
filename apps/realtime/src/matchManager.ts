import { chessEngine, type ChessState } from "@guild/game-engine/src/chess";
import type { MatchResult, PlayerRef } from "@guild/game-engine/src/types";
import type { Server } from "socket.io";
import {
  completed,
  matchState,
  result,
  type Result,
} from "@guild/shared/src/gaming";
import { internalFetch, InternalError } from "./internal";
import { changes } from "@guild/shared/src/competition";
type Live = {
  roomId: string;
  matchId: string;
  state: ChessState;
  pending?: Result;
  finished?: Result;
  retry?: ReturnType<typeof setTimeout>;
};
export class MatchManager {
  private matches = new Map<string, Live>();
  private roomIds = new Map<string, string>();
  constructor(private io: Server) {}
  get(roomId: string) {
    const id = this.roomIds.get(roomId);
    return id ? this.matches.get(id) : undefined;
  }
  start(roomId: string, matchId: string, players: PlayerRef[]) {
    const live = { roomId, matchId, state: chessEngine.createState(players) };
    this.matches.set(matchId, live);
    this.roomIds.set(roomId, matchId);
    return live;
  }
  payload(live: Live) {
    return matchState.parse({
      roomId: live.roomId,
      matchId: live.matchId,
      state: live.state,
    });
  }
  broadcast(live: Live) {
    this.io.to("room:" + live.roomId).emit("match:state", this.payload(live));
  }
  async move(roomId: string, userId: string, intent: unknown) {
    const live = this.get(roomId);
    if (!live || live.pending || live.finished)
      throw Error("Match is unavailable");
    const next = chessEngine.applyIntent(live.state, userId, intent);
    if (!next.ok) throw Error(next.error);
    live.state = next.state;
    this.broadcast(live);
    if (chessEngine.isTerminal(live.state)) {
      const outcome = chessEngine.getResult(live.state);
      await this.finish(
        live,
        outcome,
        outcome.winners.length ? "checkmate" : "draw",
      );
    }
  }
  async forfeit(roomId: string, userId: string) {
    const live = this.get(roomId);
    if (!live || live.pending || live.finished) return;
    const loser = live.state.players.find((p) => p.userId === userId),
      winner = live.state.players.find((p) => p.userId !== userId);
    if (!loser || !winner) return;
    await this.finish(
      live,
      {
        winners: [winner.userId],
        losers: [loser.userId],
        draws: [],
        scores: { [winner.userId]: 1, [loser.userId]: 0 },
        stats: {},
      },
      "forfeit",
    );
  }
  async abandon(roomId: string) {
    const live = this.get(roomId);
    if (!live || live.pending || live.finished) return;
    await this.finish(
      live,
      { winners: [], losers: [], draws: [], scores: {}, stats: {} },
      "abandoned",
    );
  }
  private async finish(
    live: Live,
    outcome: MatchResult,
    reason: "checkmate" | "draw" | "forfeit" | "abandoned",
  ) {
    if (live.pending || live.finished) return;
    live.pending = result.parse({
      roomId: live.roomId,
      matchId: live.matchId,
      result: outcome,
      reason,
    });
    await this.persist(live);
  }
  private async persist(live: Live) {
    const event = live.pending;
    if (!event || live.finished) return;
    try {
      const response = await internalFetch(
        event.reason === "abandoned"
          ? "/api/internal/matches/abandon"
          : "/api/internal/matches/complete",
        event.reason === "abandoned"
          ? { matchId: live.matchId }
          : {
              matchId: live.matchId,
              winnerUserId: event.result.winners[0],
              draws: event.result.draws,
              scores: event.result.scores,
              stats: event.result.stats,
              reason: event.reason,
            },
      );
      if (event.reason !== "abandoned") completed.parse(response);
      const notification = changes
        .nullish()
        .parse((response as { changes?: unknown }).changes);
      if (notification) {
        for (const notice of notification.matchReady)
          this.io
            .to("user:" + notice.userId)
            .emit("competition:match_ready", notice);
        for (const userId of notification.recipients)
          this.io
            .to("user:" + userId)
            .emit(
              notification.completed
                ? "competition:complete"
                : "competition:updated",
              { competitionId: notification.competitionId },
            );
      }
    } catch (error) {
      // A committed completion whose response was lost returns 409 on retry. Only the single authoritative process submits results.
      if (!(error instanceof InternalError && error.status === 409)) {
        this.io.to("room:" + live.roomId).emit("match:pending", {
          roomId: live.roomId,
          message: "Saving result. Retrying…",
        });
        live.retry = setTimeout(() => {
          void this.persist(live);
        }, 2000);
        live.retry.unref();
        return;
      }
    }
    live.finished = event;
    live.pending = undefined;
    this.io.to("room:" + live.roomId).emit("match:end", event);
    const cleanup = setTimeout(() => {
      this.matches.delete(live.matchId);
      if (this.roomIds.get(live.roomId) === live.matchId)
        this.roomIds.delete(live.roomId);
    }, 300000);
    cleanup.unref();
  }
}
