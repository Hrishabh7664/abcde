import { Chess, type Square } from "chess.js";
import type { PlayerRef, MatchResult, TurnBasedEngine } from "../types";
export interface ChessState {
  fen: string;
  initialFen: string;
  turn: "w" | "b";
  players: (PlayerRef & { color: "w" | "b" })[];
  lastMove: { from: string; to: string } | null;
  history: string[];
  check: boolean;
  legalMoves: { from: string; to: string; promotion?: string }[];
}
function board(state: ChessState) {
  const game = new Chess(state.initialFen);
  for (const move of state.history) game.move(move);
  if (game.fen() !== state.fen) throw Error("Chess state history mismatch");
  return game;
}
function snapshot(
  game: Chess,
  players: ChessState["players"],
  initialFen: string,
  lastMove: ChessState["lastMove"],
): ChessState {
  return {
    fen: game.fen(),
    initialFen,
    turn: game.turn(),
    players,
    lastMove,
    history: game.history(),
    check: game.inCheck(),
    legalMoves: game.isGameOver()
      ? []
      : game
          .moves({ verbose: true })
          .map((m) => ({
            from: m.from,
            to: m.to,
            ...(m.promotion ? { promotion: m.promotion } : {}),
          })),
  };
}
function intentValid(
  intent: unknown,
): intent is { from: Square; to: Square; promotion?: "q" | "r" | "b" | "n" } {
  if (!intent || typeof intent !== "object") return false;
  const value = intent as Record<string, unknown>;
  return (
    Object.keys(value).every((k) => ["from", "to", "promotion"].includes(k)) &&
    typeof value.from === "string" &&
    /^[a-h][1-8]$/.test(value.from) &&
    typeof value.to === "string" &&
    /^[a-h][1-8]$/.test(value.to) &&
    (value.promotion === undefined ||
      ["q", "r", "b", "n"].includes(String(value.promotion)))
  );
}
export const chessEngine: TurnBasedEngine<ChessState> = {
  createState(players, settings) {
    if (players.length !== 2 || players[0].userId === players[1].userId)
      throw Error("Chess requires two distinct players");
    const fen = (settings as { fen?: string } | undefined)?.fen;
    const game = new Chess(fen);
    return snapshot(
      game,
      players.map((p, i) => ({ ...p, color: i === 0 ? "w" : "b" })),
      game.fen(),
      null,
    );
  },
  applyIntent(state, userId, intent) {
    if (state.players.find((p) => p.color === state.turn)?.userId !== userId)
      return { ok: false, error: "not your turn" };
    if (!intentValid(intent)) return { ok: false, error: "invalid move" };
    const game = board(state);
    if (game.isGameOver()) return { ok: false, error: "match ended" };
    try {
      const move = game.move(intent);
      return {
        ok: true,
        state: snapshot(game, state.players, state.initialFen, {
          from: move.from,
          to: move.to,
        }),
      };
    } catch {
      return { ok: false, error: "illegal move" };
    }
  },
  isTerminal(state) {
    return board(state).isGameOver();
  },
  getResult(state): MatchResult {
    const game = board(state);
    if (!game.isGameOver()) throw Error("Match not terminal");
    const ids = state.players.map((p) => p.userId);
    if (!game.isCheckmate())
      return {
        winners: [],
        losers: [],
        draws: ids,
        scores: Object.fromEntries(ids.map((id) => [id, 0.5])),
        stats: {},
      };
    const loser = state.players.find((p) => p.color === state.turn)!.userId,
      winner = ids.find((id) => id !== loser)!;
    return {
      winners: [winner],
      losers: [loser],
      draws: [],
      scores: { [winner]: 1, [loser]: 0 },
      stats: {},
    };
  },
};
