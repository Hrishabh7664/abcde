# ADR-0005: Realtime boundary

## Context
Sockets outlive individual requests.

## Decision
Keep presence, chat transport, lobbies and matches in realtime. Persist through service-token web endpoints before broadcast.

## Consequences
Reconnects need persisted state and idempotent retries.
