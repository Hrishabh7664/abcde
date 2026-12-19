# ADR-0008: Leaderboard integrity

## Context
Concurrent updates can distort rank pages.

## Decision
Persist SQL window function rank snapshots from verified academic imports and authoritative game stats.

## Consequences
Page within one snapshot and test ties.
