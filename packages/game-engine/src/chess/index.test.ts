import { it } from "node:test";
import assert from "node:assert/strict";
import { chessEngine as chess, type ChessState } from "./index";
const players = [{ userId: "white" }, { userId: "black" }];
function move(
  s: ChessState,
  user: string,
  from: string,
  to: string,
  promotion?: string,
) {
  const r = chess.applyIntent(s, user, {
    from,
    to,
    ...(promotion ? { promotion } : {}),
  });
  assert.ok(r.ok);
  return r.state;
}
it("standard position, legal move and immutable original", () => {
  const s = chess.createState(players);
  assert.equal(s.turn, "w");
  assert.equal(s.legalMoves.length, 20);
  const next = move(s, "white", "e2", "e4");
  assert.equal(next.turn, "b");
  assert.equal(s.history.length, 0);
});
it("illegal move", () =>
  assert.equal(
    chess.applyIntent(chess.createState(players), "white", {
      from: "e2",
      to: "e5",
    }).ok,
    false,
  ));
it("wrong player", () =>
  assert.deepEqual(
    chess.applyIntent(chess.createState(players), "black", {
      from: "e7",
      to: "e5",
    }),
    { ok: false, error: "not your turn" },
  ));
it("extra client result is rejected", () =>
  assert.equal(
    chess.applyIntent(chess.createState(players), "white", {
      from: "e2",
      to: "e4",
      score: 99,
    }).ok,
    false,
  ));
it("Fool's Mate", () => {
  let s = chess.createState(players);
  s = move(s, "white", "f2", "f3");
  s = move(s, "black", "e7", "e5");
  s = move(s, "white", "g2", "g4");
  s = move(s, "black", "d8", "h4");
  assert.ok(chess.isTerminal(s));
  assert.deepEqual(chess.getResult(s).winners, ["black"]);
});
it("stalemate", () => {
  const s = chess.createState(players, {
    fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1",
  });
  assert.ok(chess.isTerminal(s));
  assert.deepEqual(chess.getResult(s).draws, ["white", "black"]);
});
it("50 move rule", () => {
  const s = chess.createState(players, {
    fen: "7k/8/8/8/8/8/R7/K7 w - - 100 51",
  });
  assert.ok(chess.isTerminal(s));
  assert.equal(chess.getResult(s).scores.white, 0.5);
});
it("promotion", () => {
  const s = move(
    chess.createState(players, { fen: "7k/P7/8/8/8/8/8/K7 w - - 0 1" }),
    "white",
    "a7",
    "a8",
    "q",
  );
  assert.match(s.fen, /^Q/);
});
it("repetition survives serialization", () => {
  let s = chess.createState(players);
  for (let i = 0; i < 2; i++) {
    s = move(s, "white", "g1", "f3");
    s = move(s, "black", "g8", "f6");
    s = move(s, "white", "f3", "g1");
    s = move(s, "black", "f6", "g8");
    s = JSON.parse(JSON.stringify(s));
  }
  assert.ok(chess.isTerminal(s));
  assert.equal(chess.getResult(s).draws.length, 2);
});
it("nonterminal result unavailable", () =>
  assert.throws(() => chess.getResult(chess.createState(players))));
