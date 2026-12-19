# ADR-0006: Server-authoritative gaming

## Context
Players and hosts could forge results.

## Decision
Realtime applies intents using pure engine functions. Model competition as data with CompetitionMatch.nextMatchId. The host cannot force an outcome.

## Consequences
Persist terminal match, participants and stats atomically and reject duplicate results.
