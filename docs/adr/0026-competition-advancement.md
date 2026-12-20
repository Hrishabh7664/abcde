# ADR-0026: Competition advancement and recovery

Status: Accepted
Amends: ADR-0006, ADR-0025 (startup recovery for standalone games)
Source: Phase 8a-S2 user-confirmed decisions

## Decisions

- Pick participants at creation. Three default to round-robin, two to a single elimination match, and four or more to single elimination with a third-place match. Pad to a full power-of-two tree with one real player in each bye. Persist bye winners immediately without creating synthetic players or match rows.
- Match rows are WAITING until both players connect after the creator or an ADMIN starts the competition. They use private, code-less rooms with fixed participants, ready flags and autoStart.
- Base match, participants, stats and room closure commit atomically. A second transaction locks the competition, consumes the persisted terminal match exactly once (competitionProcessedAt), advances slots, prepares new rooms and awards placements. Failed hooks return 500 and a retry uses the persisted result. A completed, processed match returns 409.
- In elimination, the first two draws or abandonments create a fresh match with alternating colors; the third resolves the bracket using ascending user ID. Actual drawn and abandoned Match records retain their true results and statistics. Round-robin draws earn half a standings point, no replay. Abandonments replay up to the same cap. Equal standings are ranked by ascending user ID.
- Single disconnection follows the existing 30-second forfeit. In a competition, when both players disconnect within the grace window, wait until both grace periods expire before abandoning; a reconnect before both expire may allow the other player to forfeit. Startup abandons only active competition matches and processes pending hooks, leaving scheduled matches intact. Standalone active matches remain IN_PROGRESS with their rooms closed and display an interruption message.
- Only COLLEGE first place receives Tournament Winner and Gaming Champion, each once for the lifetime period. FRIEND_GROUP winners and runner-up placements receive no awards. Audit each new grant.
- Realtime broadcasts committed advancement notifications to participant user rooms. Bracket clients also refresh periodically, covering missed notifications and HTTP starts.

## Scope

Competition schema, gaming services and realtime, competition and room UI, tests and documentation. Open registration remains scheduled for later work.
