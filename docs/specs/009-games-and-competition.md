---
Status: APPROVED
Source: build-plan
---
# 009 Games and competition
S1: chess wrapper with pure intent validation, repetition history, draw handling, realtime authoritative match state, atomic internal completion, stats and leaderboard integration.
S2: competition creation/start with role and college/friend validation; brackets for 2/3/4/5/8; auto-start rooms, persisted advancement, replay and recovery per ADR-0026; deterministic placements and college-first-place-only flair. Authenticated competition browse and live bracket UI. Open registration deferred. S3: continuous 2D tanks. Later games follow 8b.
Acceptance: unit legality/checkmate/draw/promotion, authenticated two-player match and result persistence, forged completion rejection, duplicate completion rejection; competition permission and scope tests, bracket cases and byes, placements and audited badges, draw caps and round-robin ties, abandoned recovery, full browser competition and standalone regression.
Affected areas: same as spec 008. ADRs 0005, 0006, 0014, 0025, 0026.
