# ADR-0014: chess.js for chess rules

Status: Accepted
Supersedes: none

## Context
Chess rules (move legality, check/checkmate, stalemate, en passant,
castling, promotion, draw by repetition) are subtle and easy to get
wrong. A well-tested rules library eliminates a category of bugs.
chess.js is a small, zero-dependency, well-maintained library.

## Decision
Add `chess.js` as a dependency of packages/game-engine only. Never
import chess.js outside packages/game-engine — wrap it in a module
that exposes the standard turn-based engine interface (createState,
applyIntent, isTerminal, getResult). The rest of the codebase
interacts with chess only through that wrapper.

## Consequences
- +1 dependency, small (zero transitive deps).
- Chess rules are trusted to chess.js; we still test the wrapper.
- If chess.js ever needs to be replaced (EOL, license change), only
  the wrapper changes.

## Scope
["packages/game-engine/**"]
