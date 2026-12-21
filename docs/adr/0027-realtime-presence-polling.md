# ADR-0027: Best-effort realtime presence polling

Status: Accepted
Amends: ADR-0005
Source: Phase 8a-S3A

## Context

The authenticated gaming lobby needs a total connected-user count. Web owns the
college-scoped room counts, while the persistent realtime process owns connected
socket state. Existing result persistence calls travel from realtime to web.

## Decision

Web may make a server-to-server GET request to realtime's internal presence
endpoint using the shared service token. The endpoint counts authenticated
sockets only. The web helper has a two-second timeout and returns null on any
failure. Lobby stats use ten-second client polling; they do not add a socket
event stream or server-side cache.

## Consequences

The internal service relationship is bidirectional: realtime calls web for
durable gaming operations, and web calls realtime for a best-effort presence
snapshot. The count can be stale between polls and may be unavailable without
affecting lobby use. The service token remains server-only.
