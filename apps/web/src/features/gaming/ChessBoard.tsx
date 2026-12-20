import { useState } from "react";
import type { MatchState } from "@guild/shared/src/gaming";
const pieces: Record<string, string> = {
  K: "♔",
  Q: "♕",
  R: "♖",
  B: "♗",
  N: "♘",
  P: "♙",
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
};
function parseFen(fen: string) {
  const positions: Record<string, string> = {};
  fen
    .split(" ")[0]
    .split("/")
    .forEach((rank, i) => {
      let file = 0;
      for (const c of rank) {
        if (/[1-8]/.test(c)) file += Number(c);
        else {
          positions["abcdefgh"[file] + (8 - i)] = c;
          file++;
        }
      }
    });
  return positions;
}
export default function ChessBoard({
  state,
  userId,
  move,
  disabled,
}: {
  state: MatchState["state"];
  userId: string;
  move: (intent: {
    from: string;
    to: string;
    promotion?: "q" | "r" | "b" | "n";
  }) => void;
  disabled: boolean;
}) {
  const [selected, select] = useState(""),
    [promotion, setPromotion] = useState<"q" | "r" | "b" | "n">("q");
  const player = state.players.find((p) => p.userId === userId);
  const turn = player?.color === state.turn && !disabled;
  const files = (player?.color === "b" ? "hgfedcba" : "abcdefgh").split("");
  const ranks =
    player?.color === "b" ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const positions = parseFen(state.fen),
    legal = turn ? state.legalMoves.filter((m) => m.from === selected) : [];
  function click(square: string) {
    if (!turn) return;
    const targets = legal.filter((m) => m.to === square);
    if (targets.length) {
      move({
        from: selected,
        to: square,
        ...(targets.some((m) => m.promotion) ? { promotion } : {}),
      });
      select("");
      return;
    }
    select(state.legalMoves.some((m) => m.from === square) ? square : "");
  }
  return (
    <div className="chess-area">
      <div className="line">
        <strong>{turn ? "Your turn" : "Opponent's turn"}</strong>
        {state.check && <span role="status">Check</span>}
        <label>
          Promotion
          <select
            value={promotion}
            onChange={(e) =>
              setPromotion(e.target.value as "q" | "r" | "b" | "n")
            }
          >
            <option value="q">Queen</option>
            <option value="r">Rook</option>
            <option value="b">Bishop</option>
            <option value="n">Knight</option>
          </select>
        </label>
      </div>
      <div role="group" aria-label="Chess board" className="chess-board">
        {ranks.flatMap((rank) =>
          files.map((file) => {
            const square = file + rank,
              light = (file.charCodeAt(0) - 97 + rank) % 2 === 0;
            const target = legal.some((m) => m.to === square);
            return (
              <button
                type="button"
                key={square}
                data-light={light}
                data-target={target}
                data-selected={selected === square}
                data-last={
                  state.lastMove?.from === square ||
                  state.lastMove?.to === square
                }
                aria-label={square}
                title={square}
                onClick={() => click(square)}
                disabled={!turn}
              >
                <span
                  aria-hidden
                  data-piece={
                    positions[square] &&
                    positions[square] === positions[square].toUpperCase()
                      ? "white"
                      : "black"
                  }
                >
                  {pieces[positions[square]] ?? ""}
                </span>
                <small aria-hidden>{square}</small>
              </button>
            );
          }),
        )}
      </div>
      <small>Moves: {state.history.join(" ") || "—"}</small>
    </div>
  );
}
