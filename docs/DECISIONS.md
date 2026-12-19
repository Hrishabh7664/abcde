# Decisions

> **ADR numbering note:** ADR-0013 = original college email format (Phase 1).
> ADR-0014 = chess.js dependency (Phase 8). ADR-0015 = hosting target
> (Phase 11). The earlier build-plan numbering (chess.js at 0013, hosting at
> 0014) is superseded by this note.

## Resolved decisions

| ID | Question | Status | Decision |
|---|---|---|---|
| D1  | OTP now or password now? | RESOLVED | password + AUTH_OTP_ENABLED=false (ADR-0003) |
| D2  | Exact ALLOWED_EMAIL_DOMAIN | RESOLVED | tsdcem.ac.in |
| D9 | Hosting target | RESOLVED | Railway per [ADR-0015](adr/0015-operations-simplicity.md) |
| D11 | Branch codes | RESOLVED | it, ce, ecs, aids, mca (ADR-0016) |
| D12 | Admission year range | RESOLVED | 2019 to currentAcademicYearStart() |
| D13 | Names with hyphens/spaces | RESOLVED | reject; [a-z]+ only |

## Open decisions

ID | Question | Blocks | Owner | Status | Decision or default
---|---|---|---|---|---
D3 | Password reset flow? | Support | Operations | OPEN | Admin reset via script
D4 | Which five launch games and which need a server tick? | 009 | Gaming | OPEN | Chess, checkers, connect-four, tic-tac-toe, quiz duel. Confirm tick needs in spec
D5 | Top confession of the day public on landing? | 004 | Product | OPEN | Authenticated-only
D6 | Confession images allowed? | 004 | Moderation | OPEN | Text only in v1
D7 | Discovery mutual opt-in only? | 011 | Product | OPEN | Mutual opt-in
D8 | Who grants MAINTAINER? | 006 | College admin | OPEN | ADMIN
D10 | Academic import format and verifier? | 007 | College admin | OPEN | CSV import by ADMIN
