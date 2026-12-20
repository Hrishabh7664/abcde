# CampusHub active build plan

## Spec promotion scope

Only the specs listed here qualify for agent promotion. Create missing files
from the template at the start of their phase. Complete the contract and affected
areas, add `Source: build-plan` in YAML frontmatter, then promote and re-read.
All other specs require explicit human approval.

Phase | Specs
---|---
1 | 001 Auth and shell
2 | 002 Feed, 012 Moderation and audit (reports and append-only AuditLog from first use)
3 | 003 Communities
4 | 004 Confessions, 012 Moderation and audit (privileged lookups)
5 | 005 College Corner
6 | 006 Tech Club
7 | 007 Leaderboards, 013 Badges and flair propagation (`docs/specs/013-badges.md`)
8 | 008 Gaming lobby, 009 Games and competition
9 | 010 Personal
10 | 011 Discovery
11 | Verify all of the above

## Product summary (the end state)
CampusHub is a private, college-only social + gaming hub for TSDCEM students.
Only emails matching ALLOWED_EMAIL_DOMAIN can sign up. JWT auth in httpOnly
cookies (no OTP in this release; AUTH_OTP_ENABLED=false). One app shell whose
entire look changes per section.

Sections and routes:
  /login                       Landing (pre-auth)
  /feed                        Feed
  /c/[slug]                    Community page
  /confessions                 Confessions
  /corner                      College Corner
  /tech-club                   Tech Club
  /leaderboards                Leaderboards (3 tabs)
  /gaming                      Gaming lobby
  /gaming/[game]/[roomId]      Live match
  /messages                    Personal (DM + group chat)
  /discover                    Discovery (opt-in matching)
  /u/[userId]                  Student profile
  /profile                     Own profile + editing

Section theme moods (one AppShell, data-section attribute, CSS vars):
  feed         clean, airy campus-quad feel
  communities  energetic club-fair look with warm gradients
  personal     cozy private-room feel
  gaming       dark neon arcade-style
  confessions  mysterious after-hours purple
  corner       physical corkboard notice-board with pinned paper cards
               and ink-stamp statuses
  tech-club    dark terminal-style read-only space
  leaderboards wall-of-fame feel with three tab styles

Landing screen (exact): CampusHub logo, tagline
"made for the students of tsdcem by the student of tsdcem 😉", email field,
Continue button, OTP pop-up (presentational; disabled behind AUTH_OTP_ENABLED).
Mobile: bottom tab bar under 768px. Sign-out top-right on every signed-in screen.

## Execution protocol (every phase)
1. Read the phase's spec. If status is DRAFT, promote it to APPROVED by
   filling in missing sections from this prompt, then re-read it.
2. Restate the acceptance criteria in one line each.
3. Implement in vertical slices. After each slice run:
     pnpm typecheck && pnpm lint && pnpm test && pnpm check:invariants
   Fix failures before the next slice. Never add a dependency without an ADR.
4. End of phase: update docs/plans/active/current.md (Done / Next / Blockers /
   New facts), run pnpm smoke, then REPORT and STOP. Do not start the next
   phase until the human replies "continue".
5. Never edit outside the spec's Affected areas. Never weaken an invariant.
   Never return raw Prisma models from a route handler.

## Phases (do them in order)

### Phase 0 — Verify guardrails and plan
- Run: node scripts/check-invariants.selftest.mjs && node scripts/check-invariants.mjs .
- Run: pnpm smoke
- Confirm docs/specs/001-auth-and-shell.md is APPROVED.
- Confirm D1, D2 and D11–D13 against docs/DECISIONS.md.
- Report: guardrail status, open decisions, phase plan for all phases below.
- STOP.

### Phase 1 — Monorepo skeleton, auth, shell (Spec 001)
Build the foundation everything depends on.

1a. Workspace skeleton
- pnpm-workspace.yaml with apps/* and packages/*
- apps/web: Next.js 14+ App Router, TypeScript strict, Tailwind, ESLint
- apps/realtime: Node 20, TypeScript, Socket.IO, Redis adapter deferred to Phase 8
- packages/shared: zod schemas + DTO types + constants (error codes, role enum,
  visibility enum, section ids)
- packages/game-engine: empty placeholder with package.json and tsconfig;
  real content comes in Phase 8
- Root package.json scripts: dev (runs both apps), build, typecheck, lint,
  test, test:e2e, db:migrate, check:invariants, smoke
- Native PostgreSQL 16 with separate schemas per ADR-0015. Redis 7 begins in Phase 8.
- .env.example with DATABASE_URL, REDIS_URL, JWT_ACCESS_SECRET,
  JWT_REFRESH_SECRET, ALLOWED_EMAIL_DOMAIN, AUTH_OTP_ENABLED=false,
  INTERNAL_SERVICE_TOKEN, S3_* placeholders

1b. Prisma schema (Phase 1 subset only — do not add other tables yet)
- College(id, name, emailDomain)
- User(id, collegeId, email, passwordHash, ver, emailVerifiedAt, createdAt)
- UserRole(userId, role) — STUDENT default
- StudentProfile(userId, fullName, branch, admissionYear, division, bio, avatarUrl)
- Migration + seed script that creates the TSDCEM College row from env.
- Update docs/data-model.md with the exact columns as built.

1c. Auth (Spec 001)
- POST /api/auth/signup { email, password, fullName, branch, admissionYear, division }
- POST /api/auth/login { email, password }
- POST /api/auth/refresh — rotates refresh cookie
- POST /api/auth/logout — clears cookies
- GET /api/me — { id, email, roles, profile, badges: [] }
- JWT access 15m + refresh 30d, httpOnly/Secure/SameSite=Lax cookies
- Claims: sub, collegeId, roles, ver
- argon2id for password hashing
- Follow [ADR-0016](../adr/0016-branch-codes-and-program-durations.md) and [spec 001](001-auth-and-shell.md).
  Validate lowercase input before normalization. Use collegeEmailSchema and
  signupSchema with ALLOWED_EMAIL_DOMAIN defaulting to tsdcem.ac.in. Derive
  academic year from admissionYear each July UTC. Return 400 VALIDATION for
  invalid addresses or mismatched profile fields and never log email. Allow
  use while emailVerifiedAt is null. Only ADMIN may record enrollment checks
  through POST /api/admin/users/:id/verify-email.
- Generic error responses (no email enumeration)
- withRoute wrapper: zod validate, auth, roles, rate limit, error envelope
  { error: { code, message, fieldErrors? } } with codes AUTH_INVALID,
  FORBIDDEN, NOT_FOUND, VALIDATION, RATE_LIMITED, CONFLICT
- Rate limit: auth 10/min/IP, everything else default 60/min/user

1d. Landing + AppShell (Spec 001)
- /login renders CampusHub logo, the exact tagline, email field, Continue
  button. OTP pop-up component exists; when AUTH_OTP_ENABLED=false the popup
  is shown but Continue proceeds to password entry (login if email exists,
  signup if new). Never render UGC on this page (S15).
- Display firstname.lastname_branch_year@tsdcem.ac.in as helper text.
  Use selects for branch and admissionYear.
- AppShell: sidebar (>=768px), bottom tab bar (<768px), header with sign-out
  top-right, root element has data-section from sectionForPath().
- sectionForPath in src/lib/sections.ts maps routes to the 8 section ids.
- src/styles/sections/<id>.css defines tokens: --bg, --bg-elevated, --border,
  --text, --text-muted, --accent, --accent-contrast, --radius, --shadow,
  --font-display. Components use tokens only (no hex).
- Empty placeholder pages for every section route so navigation works.

1e. Realtime skeleton
- apps/realtime boots, verifies JWT cookie on connect, joins user room,
  exposes a presence ping. No game logic yet.
- Internal service token middleware on /internal/* endpoints in apps/web.
- apps/web exposes POST /api/internal/ping that only accepts the service token
  (proves the boundary works).

1f. Seed script
- Creates College(TSDCEM, emailDomain from env)
- Creates one ADMIN user from env ADMIN_EMAIL + ADMIN_PASSWORD for local testing. Also create one MAINTAINER and one COLLEGE_REP from separate local credentials.

Verify (must all pass):
  pnpm typecheck && pnpm lint && pnpm test && pnpm check:invariants
  pnpm test:e2e (at least: login with allowed domain succeeds; disallowed domain returns 400 VALIDATION; sign-out clears cookies; mobile viewport renders bottom tab bar;
  every section route loads with the correct data-section value)
Run pnpm test --filter auth and pnpm test:e2e --grep "email format". Report the ADR-0016 matrix counts and exceptions.
Report files changed by layer, tests added, invariants touched, deviations.
STOP.

### Phase 2 — Feed (Spec 002)
- Post entity + Comment + Vote + Attachment + PollOption + PollVote + Bookmark
  + Report + AnonymousAlias (per docs/data-model.md)
- Visibility: { COLLEGE, BRANCH, YEAR, DIVISION, COMMUNITY }. Scope written
  from author's StudentProfile at write time (snapshot). scopeFilter in repo.
- POST /api/posts (type TEXT|IMAGE|LINK|POLL|QUESTION, optional isAnonymous,
  optional communityId). If isAnonymous, create AnonymousAlias(threadKey, authorId).
- GET /api/posts?scope=college|branch|year|division&sort=new|trending|top&cursor
- GET /api/posts/:id
- POST /api/posts/:id/vote { value: 1 | -1 } — upsert; changes allowed; DB unique
- POST /api/posts/:id/comments { body, parentId?, isAnonymous? }
- GET /api/posts/:id/comments — cursor pagination, threaded
- POST /api/posts/:id/report { reason, note? }
- POST /api/posts/:id/bookmark, DELETE /api/posts/:id/bookmark
- Poll: POST /api/posts with type=POLL includes options[]; POST /api/posts/:id/vote-poll
  unique(postId, userId)
- Serializers toPublicPost / toPublicComment strip authorId, email, profile links
  when isAnonymous. Test asserts no authorId key in the JSON response for
  anonymous rows (S5).
- Feed UI at /feed with section theme "feed": tabs (Trending, Latest, Top),
  scope filter (College / Branch / Year / Division), post composer with poll
  and anonymous toggle, post card with vote, comment count, share, bookmark,
  report menu, flair slot.
- Ranking: trending = score / (age_hours + 2)^1.5, recency-weighted, computed
  in SQL in a repository. Never load the full table into JS.
- Search bar at the top of /feed (this is the ONLY place with a global search
  bar per the design): searches people, communities, and posts. Start with
  posts + people; communities come in Phase 3.
- Optimistic UI for votes and bookmarks only, with rollback on error.

Verify: unit + integration tests for every endpoint, anonymous leak test,
E2E create post → vote → change vote → comment → reply → report.
STOP.

### Phase 3 — Communities (Spec 003)
- Community + CommunityMember entities (already in data-model).
- kind: ACADEMIC | BRANCH | YEAR | DIVISION | PUBLIC | TECH_CLUB.
- Auto-join communities on signup: College-wide, user's branch, user's year,
  user's division (create on first boot from seed). isAutoJoin=true.
- POST /api/communities { name, description, visibility } — any STUDENT can
  create a PUBLIC community. Slug auto-generated, unique.
- GET /api/communities?cursor — list public + user's joined
- GET /api/communities/:slug — page
- POST /api/communities/:id/join, DELETE /api/communities/:id/join
- Posts with communityId appear in that community's feed (scope filter).
- /c/[slug] page with section theme "communities": warm gradient hero, member
  count, join/leave button, community feed, moderator controls for community
  owner (edit name/desc, remove posts).
- Create-community modal from the communities list page (need a list page at
  /communities too, with section theme "communities").
- Extend the feed search bar to also return community matches.

Verify: E2E create community → join → post inside community → post visible
in community feed only → leave. Integration: non-member cannot post.
STOP.

### Phase 4 — Confessions (Spec 004)
- Reuses Post with type=CONFESSION, isAnonymous=true, visibility=COLLEGE,
  communityId=null.
- AnonymousAlias stable per confession (threadKey = postId).
- Deeply nested comments: parentId chain. UI renders collapsible threads
  (3 levels visible by default, deeper collapses behind a toggle).
- /confessions page with section theme "confessions" (purple after-hours).
  Feed sorted by upvotes desc, recent second.
- Leaderboard strip: "Top confession of the day" — daily top by score among
  confessions created in the last 24h. Use a LeaderboardSnapshot-like query,
  not a full scan. Displayed ONLY on /confessions and (authenticated) on the
  app dashboard, never on the pre-auth landing (S15).
- Confessions are text-only in this release (D6 default). Images rejected
  server-side.
- Report/flag works the same as feed.
- De-anonymization: moderator-only service in src/server/moderation/ that
  requires a reason and writes an AuditLog row (S13). No endpoint to reverse
  unless role MODERATOR/ADMIN and reason is non-empty. Test asserts STUDENT
  gets 403.

Verify: anonymous leak test (post + comment), deep thread render, top-of-day
query correctness with fixtures.
STOP.

### Phase 5 — College Corner (Spec 005)
- Post(type=QUESTION) + QuestionMeta(postId, status, resolvedAt?, isOfficial)
  status: OPEN | UNDER_REVIEW | RESPONSE_RECEIVED | RESOLVED
- OfficialResponse(id, postId, repUserId, body, isVerified, createdAt).
  Only users with role COLLEGE_REP can post responses via
  POST /api/corner/:id/respond; role check server-side (S3).
- Endpoints:
  POST /api/corner/questions — same shape as feed POST with type=QUESTION,
    isAnonymous supported.
  POST /api/corner/questions/:id/status { status } — COLLEGE_REP or MODERATOR
    only; transitions validated (OPEN → UNDER_REVIEW → RESPONSE_RECEIVED →
    RESOLVED, with RESOLVED → OPEN allowed by moderators).
  POST /api/corner/questions/:id/respond { body } — COLLEGE_REP only.
  GET /api/corner/feed?sort=most_supported|recent — most_supported ranks by
    vote score + engagement.
  GET /api/corner/leaderboard — top 50 by support score (daily snapshot,
    query window function).
- /corner page with section theme "corner": corkboard visual, pinned paper
  cards, ink-stamp statuses (each status has a distinct stamp style). Each
  card shows: title, upvote count, signature count (comments), status stamp,
  official response section visually distinct from student comments.
  "Add your signature" = upvote + optional comment prompt.
- Filter tabs: Open / Under Review / Response Received / Resolved / All.
- Responses section clearly separates student comments from official
  responses (verified badge, different background, timestamp, rep name and
  role).
- Seed 2 COLLEGE_REP users in local dev for testing.

Verify: E2E COLLEGE_REP responds → status transitions → resolved → visible in
leaderboard. Integration: STUDENT cannot respond (403), STUDENT cannot change
status (403).
STOP.

### Phase 6 — Tech Club (Spec 006)
- TechClubPost entity (already in data-model).
- Reads: any authenticated STUDENT per ADR-0016. Writes (POST/PATCH/DELETE): role MAINTAINER
  only, checked server-side (S8). ADMIN grants MAINTAINER via
  POST /api/admin/users/:id/roles (admin-only).
- Endpoints: GET /api/tech-club/posts?cursor, GET /api/tech-club/posts/:id,
  POST /api/tech-club/posts, PATCH /api/tech-club/posts/:id,
  DELETE /api/tech-club/posts/:id (soft delete)
- /tech-club page with section theme "tech-club": dark terminal aesthetic,
  monospace for code blocks, markdown rendering for post bodies, read-only
  banner for non-maintainers, composer only shown to MAINTAINER.
- Seed one MAINTAINER user in local dev from env.

Verify: integration — STUDENT gets 403 on every write endpoint; MAINTAINER
succeeds. E2E — MAINTAINER posts, STUDENT reads, STUDENT cannot see composer.
STOP.

### Phase 7 — Leaderboards + Badges (Specs 007 and 013)

7a. Badges
- Badge(id, key, name, description, icon) — seeded with: campus_elite,
  academic_excellence, community_contributor, gaming_champion,
  tournament_winner, helpful_student
- UserBadge(userId, badgeId, awardedAt, source, periodKey?) — unique per
  (userId, badgeId, periodKey)
- <Flair> component reads UserBadge and renders consistently across feed,
  comments, lobby, leaderboards, profiles. One component, no per-surface forks.

7b. Academic Leaderboard
- AcademicRecord entity (already in data-model): imported by ADMIN, never
  self-reported.
- POST /api/admin/academic/import (ADMIN only) accepts a CSV, writes records.
- Daily job (write as a script src/jobs/compute-leaderboards.ts, runnable via
  pnpm job:leaderboards and in CI): computes top 50 college-wide, branch-wise,
  year-wise; writes LeaderboardSnapshot rows with rank via SQL window function
  over a repository query. Never rank in JS.
- Award Campus Elite flair to top 50 college-wide, verified records only
  (periodKey = "all-time"). Self-reported positions do not qualify for the
  flair (see 7b-ii and ADR-0020). Flair is stored in UserBadge; the API
  reads it from UserBadge, never recomputed per request.

7b-ii. Profile editing + self-reported SGPA (ADR-0020)

The profile page at /u/[userId] gains an Edit Profile section when the
viewer is the profile owner. Fields editable:
- bio (existing)
- avatarUrl (existing)
- sgpa (new — self-reported, validated 0.00..10.00, 2 decimals)
- semester (new — optional, integer 1..12)
- showSgpaOnProfile (new — toggle, default false)

Endpoints:
- GET  /api/profile — returns own profile including email, roles,
  self-reported academic data, verified AcademicRecord if present,
  flairs, stats
- PUT  /api/profile — { bio?, avatarUrl? } (existing fields, new endpoint)
- PUT  /api/profile/academic — { sgpa, semester? } upserts
  StudentAcademicSelfReport
- PUT  /api/profile/privacy — { showSgpaOnProfile } toggles visibility

Profile page sections (/u/[userId]):
- Header: avatar, full name, branch, admission year, division,
  derived academic year, flairs
- Bio
- Academic section:
    * If verified AcademicRecord exists: show it with a "Verified" badge
    * Else if self-reported exists: show with "Self-reported" label
    * If viewing own profile: Edit button → inline form for sgpa/semester
    * If viewing someone else's profile: shown only if their
      showSgpaOnProfile = true OR verified record exists
- Stats: post count, comment count, helpful marks received, gaming stats
- Recent activity: last 10 posts + comments (scoped by viewer's access)
- Edit button (own profile only) opens a section for editing

Leaderboard job updates (compute-leaderboards.ts):
- For each user, pick academic value:
    1. Latest verified AcademicRecord.gpaOrPercent if exists
    2. Else StudentAcademicSelfReport.sgpa if exists
    3. Else skip user
- Snapshot rows include `verified: boolean` (true if source was
  AcademicRecord, false if self-reported)
- Campus Elite — Top 50 flair awarded ONLY from verified-ranked users,
  even if a self-reported user lands in the top-50 numeric position

UI on /leaderboards (Academic tab):
- Each row shows a small "self-reported" tag for unverified users
- Top 50 by numeric SGPA regardless of source; flair badge appears on
  verified users in that top 50, not on self-reported ones
- Tooltip on "self-reported": "Not yet verified against college records"

DoD:
- Integration: PUT /api/profile/academic upsert works; sgpa out of range
  returns 400; leaderboard job picks verified over self-reported
- Integration: Campus Elite flair not awarded to a self-reported user even
  if they're rank 1
- E2E: user updates SGPA on profile → appears in academic leaderboard →
  shows "self-reported" tag → verified admin import overrides → row updates
  to "verified" → flair awarded

7c. Community Leaderboard
- Signals: accepted answers (College Corner responses marked resolved),
  helpful marks (a "helpful" reaction on comments, add as a small extension
  of Vote with targetType=COMMENT and a separate reaction type OR a
  HelpfulMark table — choose one, add an ADR), quality discussion score
  (post score weighted down by spam heuristics: min body length, self-votes
  ignored, deleted excluded, per-post cap).
- Compute daily snapshot; award Community Contributor and Helpful Student
  badges by threshold.

7d. Gaming Leaderboard (schema first, populated in Phase 8)
- GameStat(userId, gameId, played, wins, losses, draws, highScore, updatedAt)
  unique(userId, gameId)
- Match entity placeholder (real writes in Phase 8)
- LeaderboardSnapshot for GAMING_OVERALL and GAMING_<game>, weekly / monthly /
  all-time.

7e. UI
- /profile: alias route for /u/[currentUserId] with edit mode pre-enabled.
  Same rendering as /u/[userId]; edit controls appear because the viewer
  is the owner.
- /leaderboards with section theme "leaderboards": three tabs (Academic,
  Gaming, Community). Each tab has podium (top 3) + table (top 50) styling
  distinct per tab. Flairs render via <Flair>.
- /u/[userId] profile page shows profile, flairs, stats summary.
- Flairs appear on: feed post cards, comments, lobby (Phase 8), leaderboards,
  profile page.

Verify: integration for snapshot computation (rank correctness with fixtures),
flair rendering in <Flair> tests, E2E leaderboard tabs render top 50 with
flairs.
STOP.

### Phase 8 — Gaming: lobby, five games, competition (Specs 008 and 009)

8a. Data + engine
- Introduce FriendRequest and Friendship using the Phase 9 definitions and implement listAcceptedFriends(userId) for the lobby and tournaments.
- Game(id, key, name, minPlayers, maxPlayers, modes) — seed:
  chess, checkers, connect_four, tic_tac_toe, quiz_duel
- GameRoom(id, gameId, hostId, code?, visibility, capacity, status, settings)
  status: WAITING | IN_PROGRESS | CLOSED
- RoomMember(roomId, userId, team?, ready, joinedAt)
- Match(id, roomId, gameId, competitionId?, status, winnerUserId?,
  winnerTeam?, startedAt, endedAt)
- MatchParticipant(matchId, userId, team?, score, result, stats)
- Competition(id, gameId, format, status, createdById, scope, createdAt)
  format: SINGLE_ELIM | ROUND_ROBIN ; scope: COLLEGE | FRIEND_GROUP
- CompetitionMatch(competitionId, round, matchId, nextMatchId?, slot)

8b. packages/game-engine
Every game exports: createState(players, settings) -> State,
applyIntent(state, userId, intent) -> { ok, state | error },
isTerminal(state) -> boolean, getResult(state) -> { winners[], losers[],
scores }.

- chess: use chess.js for rules (add ADR-0014 for the dependency, wrap it in
  game-engine so the rest of the app never imports chess.js directly).
  Intents: { from, to, promotion? }. Terminal: checkmate, stalemate,
  draw by repetition/50-move.
- checkers: standard 8x8 international rules, pure implementation. Intents:
  { from, to }. Terminal: no legal moves or all pieces captured.
- connect_four: 7x6, pure. Intents: { column }. Terminal: four in a row or
  board full.
- tic_tac_toe: 3x3, pure. Intents: { cell }. Terminal: three in a row or
  board full.
- quiz_duel: seeded question pool in DB (QuizQuestion table, seed 200+
  general-knowledge questions with 4 options and correct answer). Turn-based:
  server picks a question, current player has 10s to answer, correct = +1,
  wrong = 0. Terminal: first to 5 points or question pool exhausted for the
  match. No new ADR needed (no dependency).

8c. Realtime gaming (apps/realtime)
- Room lifecycle over Socket.IO:
  room:create (public or private with code), room:join, room:leave,
  room:ready, room:start (host only), match:intent, match:state (broadcast),
  match:end (broadcast).
- Server is the ONLY authority (S7). It keeps match state in memory, validates
  every intent through game-engine, applies, broadcasts new state.
- On terminal, realtime calls POST /api/internal/matches/complete with the
  service token, payload { matchId, participants, winnerUserId?, winnerTeam?,
  scores, stats }. apps/web writes Match + MatchParticipant + GameStat in one
  transaction.
- Client never sends score, winner, or result. Test: forged payload returns 403.
- Timeout: if the active player does not act within 30s, the server forfeits
  their turn for that game (chess: random legal move; checkers/connect_four/
  tic_tac_toe: forfeit the match; quiz_duel: skip question). Document the
  per-game timeout policy in the spec.

8d. Lobby UI
- /gaming with section theme "gaming" (dark neon arcade).
- Sections: Available games (cards with min/max players and player counts),
  Active public rooms (list, join button), Friends currently playing (from
  presence), Recent matches (user's last 10), Game-specific leaderboard
  strip, buttons: Create Room / Join Room by code / Quick Match.
- Create Room modal: game select, visibility (public/private), capacity,
  settings per game (time control for chess, question count for quiz_duel,
  etc.). Private rooms generate a 6-char room code (uppercase letters +
  digits).
- Quick Match: server finds an open public room with capacity, or creates
  one and shows "waiting for players".
- Room page /gaming/[game]/[roomId]: lobby view (members, ready toggle, host
  can start when >= minPlayers ready), then live board view (game-specific
  component), then result view (winner, scores, "rematch" and "back to lobby").

8e. Competition mode
- Creator (ADMIN or MAINTAINER by default; expandable later) starts a
  Competition from the lobby: pick game, format (SINGLE_ELIM default), scope
  (COLLEGE or FRIEND_GROUP), participant list (invite by username or open
  to all students for COLLEGE scope).
- Bracket generation in a service using CompetitionMatch.nextMatchId + slot.
- Host approves starting the competition ("when I allow it"). Endpoint
  POST /api/competitions/:id/start (host only, or ADMIN).
- Matches are created and played through the same realtime flow; each match
  result advances the winner into the next slot server-side. Host CANNOT
  force a winner (test asserts a forged result submission fails).
- Top 3 determination: single elimination with a 3rd-place match when the
  bracket has >= 4 players (final losers play a 3rd place match). For 2-3
  players, 3rd place is determined by bracket placement (round-robin fallback
  for 3). Record top 3 in CompetitionPlacement(competitionId, userId, place)
  and award Tournament Winner + Gaming Champion flairs via Phase 7's
  UserBadge.
- Friend-group tournaments: same Competition entity, scope=FRIEND_GROUP,
  participant list restricted to the creator's friends (Friendship lookup).

8f. Match history + stats
- GET /api/gaming/matches?game&cursor — user's recent matches
- GameStat updated in the same tx as Match completion
- Weekly/monthly leaderboard snapshots computed by the same job in Phase 7

Verify (must all pass):
- Unit: every game-engine function (createState/applyIntent/isTerminal/getResult)
  has tests including terminal conditions.
- Integration: internal match completion endpoint rejects forged payload (403),
  valid payload writes Match + MatchParticipant + GameStat in one tx.
- E2E: create private room with code → second user joins by code → both ready
  → host starts → play one full match of tic-tac-toe → result persists →
  GameStat incremented → leaderboard shows both players.
- E2E: competition with 4 players (tic-tac-toe) → bracket generated → start →
  2 semi matches → final + 3rd place match → top 3 recorded → flairs awarded.
STOP.

### Phase 9 — Personal: friends, DM, group chat (Spec 010)

9a. Friends
Extend the Phase 8 schema with the full search, request, accept, block and unfriend flow.
- FriendRequest(id, fromUserId, toUserId, status, createdAt)
  status: PENDING | ACCEPTED | DECLINED | BLOCKED
- Friendship(userAId, userBId, createdAt) with ordered pair (a < b)
- Endpoints:
  GET /api/friends/search?q=<name> — searches StudentProfile.fullName +
  email local part. Returns public profile stubs only (no email, no DM access
  unless already friends). Rate limit 30/min/user.
  POST /api/friends/request { toUserId }
  POST /api/friends/request/:id/accept
  POST /api/friends/request/:id/decline
  DELETE /api/friends/:userId — unfriend
  GET /api/friends — list + pending incoming/outgoing
- "Friends become noticeable after they accept": feed sidebar and lobby show
  online friends. Block prevents request and any message.

9b. Conversations
- Conversation(id, collegeId, type DM|GROUP, title?, createdById, createdAt)
- ConversationParticipant(conversationId, userId, role, joinedAt, lastReadAt)
- Message(id, conversationId, senderId, body, createdAt, editedAt?, deletedAt?)
- MessageAttachment(id, messageId, url, mime, sizeBytes)
- Endpoints:
  GET /api/conversations — list with last message preview
  POST /api/conversations { type, participantIds, title? } — DM requires exactly
  one other participant; GROUP requires >= 2. DM creation dedupes (existing DM
  between the two users returns the existing conversation).
  GET /api/conversations/:id/messages?cursor
  POST /api/conversations/:id/messages { body } — persists, then realtime
  broadcasts to members
  PATCH /api/conversations/:id — title edit (GROUP owner)
  POST /api/conversations/:id/leave
  POST /api/conversations/:id/participants (add) — GROUP only
  DELETE /api/conversations/:id/participants/:userId (remove) — GROUP owner

9c. Realtime chat (apps/realtime)
- Client emits chat:send { conversationId, body } → server calls apps/web
  internal endpoint to persist → broadcasts chat:new to all members.
- Read receipts: chat:read { conversationId, messageId } updates lastReadAt
  via internal endpoint.

9d. Personal UI
- /messages with section theme "personal" (cozy private room): two-pane
  layout (conversation list left, active conversation right). On mobile,
  full-screen chat with back button.
- New conversation button → pick from friends (DM) or multi-select friends
  (GROUP) with optional title.
- Friend search UI is in this page as a tab, NOT in the feed search bar
  (the feed search bar is for people/communities/posts discovery only).
- Group chat header: title, member count, "add member" button, "leave" menu.

Verify: integration for request/accept flow, DM dedupe, group add/remove,
message persistence. E2E: search friend → request → accept (other account) →
DM → send message → appears in realtime on the other side → create group
chat → add third member → message delivered.
STOP.

### Phase 10 — Discovery (Spec 011)

- DiscoveryProfile(userId, openToMeet, openToDate, visible, updatedAt)
- InterestTag(id, key, label) — seed ~50 tags (sports, music, coding, chess,
  reading, film, photography, debate, robotics, travel, etc.)
- UserInterest(userId, tagId)
- DiscoveryMatch(userAId, userBId, reason, createdAt) unique(a, b)
- Endpoints:
  PUT /api/discover/profile { openToMeet, openToDate, visible, interests: tagIds[] }
  GET /api/discover/suggestions?cursor — returns users with shared tags,
  same collegeId, visible=true, blocked=0. Never returns users who have not
  set visible=true. Reason field: "shared interests: chess, coding" etc.
  No score, no ranking of people (S16). Sort by shared tag count desc, then
  branch proximity, then recent activity.
  POST /api/discover/request { toUserId, kind: MEET | DATE } — creates a
  pending discovery match request
  POST /api/discover/request/:id/accept — mutual reveal: unlocks DM path
  (creates a DM conversation or a "connect" action that opens one)
  POST /api/discover/request/:id/decline
  POST /api/discover/block/:userId
- UI at /discover with section theme "personal" (shared cozy tone; discovery
  is a personal-space feature, not a separate world):
  - Onboarding card: "Find people with similar interests" — set your tags,
    toggle openToMeet and openToDate, toggle visible.
  - Suggestions list: profile card (avatar, name, branch, year, shared tags
    highlighted), buttons: "Connect" (MEET), "Connect +" (DATE, only visible
    if both openToDate), "Block".
  - No counters, no "views", no attractiveness score, no swipe animation
    (S16 forbids it).
  - Requests tab: incoming pending requests to accept/decline.
- Language: never say "dating" in UI copy. Use "Connect", "Meet students with
  similar interests". The DATE kind is an internal enum value only, surfaced
  in UI as a secondary option ("open to more") without explicit dating copy.

Verify: integration — non-visible users never returned, blocked users never
returned, request/accept mutual reveal unlocks DM. E2E — set profile, see
suggestions with shared tag highlight, send request, accept on other account,
DM opens. Report confirms no scoring/view-count/attractiveness logic anywhere.
STOP.

### Phase 11 — Polish, E2E, and deploy

11a. Mobile + accessibility pass
- Every page works at 375px and 768px. Bottom tab bar under 768px on every
  signed-in page. Sign-out top-right always.
- Focus visible on every interactive element. Labels on every input. Contrast
  >= 4.5:1 across all 8 section themes.
- Every data view has loading, empty, error states.

11b. Full E2E suite (Playwright)
Run the 10 critical paths from docs/guidelines/testing.md plus the new ones
from this prompt:
  1. login allow + reject
  2. post + vote + change vote + comment + reply + report
  3. anonymous post hides author in API response and DOM
  4. join + create community
  5. DM + group + friend search/accept
  6. private room code + full match (chess) + stats persist
  6b. 2d_tanks match → both clients see movement within 200ms → result persists
  6c. slither 4-player round → smooth canvas movement → result persists
  7. competition: 4 players → 2 semis → final + 3rd place → top 3 recorded
  8. report → moderator marks actioned → AuditLog row exists
  9. Tech Club: student denied, maintainer allowed
  10. leaderboard tabs render top 50 with flairs
  11. confessions: top-of-day excludes pre-auth landing
  12. college corner: rep responds → status transitions → resolved
  13. discovery: opt-in only, mutual reveal unlocks DM, no score field anywhere
  14. mobile: bottom tab bar, section theme change, sign-out reachable

11c. Deployment prep
- Add deploy notes to ARCHITECTURE.md: apps/web on Vercel or Railway,
  apps/realtime on Railway/Fly/Render (must be a long-running process, not
  serverless), Postgres + Redis on Railway or a managed service,
  S3-compatible bucket (Cloudflare R2 or AWS S3).
- .github/workflows/ci.yml runs: typecheck, lint, test, check-invariants,
  smoke, prisma migrate deploy, test:e2e (Playwright in headless chromium).
- Verify D9 and Railway against ADR-0015.
- docs/tech-debt.md — final pass; every remaining TODO(DEBT-*) has a row.

11d. Final review
- Run: pnpm typecheck && pnpm lint && pnpm test && pnpm check:invariants
  && pnpm smoke
- Run: pnpm test:e2e
- Report the full acceptance checklist below.

## Final acceptance checklist (must all be true before reporting done)

Auth and shell
[ ] Only current-student addresses meeting ADR-0016 and ALLOWED_EMAIL_DOMAIN can sign up (S1) — test proves it
[ ] JWT in httpOnly/Secure/SameSite=Lax cookies, 15m access + rotating refresh (S2)
[ ] Landing shows logo + exact tagline + email + Continue + OTP popup
    (OTP disabled via AUTH_OTP_ENABLED=false)
[ ] Landing renders zero UGC (S15)
[ ] Every section route sets data-section and the theme actually changes
[ ] Mobile < 768px shows bottom tab bar; sign-out is top-right on every
    signed-in screen

Feed
[ ] Posts of all types (TEXT, IMAGE, LINK, POLL, QUESTION) create, render,
    and respect visibility scope
[ ] One vote per user per target enforced by DB unique constraint (S6)
[ ] Anonymous post and comment hide authorId in the API response (S5)
[ ] Report creates a Report row and is visible to moderators
[ ] Bookmarks persist

Communities
[ ] Auto-join for college / branch / year / division on signup
[ ] Public community create + join works; posts are visible only to members
    and matching scope

Confessions
[ ] Deep nested collapsible threads render
[ ] Top confession of the day computed without a full scan and shown only
    after authentication
[ ] Moderator de-anonymization requires MODERATOR/ADMIN + reason + audit row

College Corner
[ ] Statuses OPEN / UNDER_REVIEW / RESPONSE_RECEIVED / RESOLVED all reachable
    by COLLEGE_REP, visual ink-stamp per status
[ ] Official responses are visually distinct from student comments
[ ] College Corner leaderboard ranks by support score

Tech Club
[ ] Reads open to all authenticated students; writes blocked for non-MAINTAINER (S8)

Leaderboards and flairs
[ ] Academic board prefers verified records and labels self-reported fallback.
    SQL ranks the top 50. Only verified top-50 users earn Campus Elite in UserBadge.
[ ] Community board uses weighted signals, spam-resistant
[ ] Gaming board uses server-written Match results only
[ ] <Flair> renders consistently in feed, comments, lobby, leaderboards,
    and profile

Gaming
[ ] Five playable games at launch: chess, 2d_tanks, slither, paperio
    (four engines), plus minimilitia "Coming soon" card
[ ] 2d_tanks control scheme matches the confirmed spec in Phase 8a4
[ ] Two engine interfaces: turn-based (chess) and continuous
    (2d_tanks, slither, paperio)
[ ] Removed games (checkers, connect_four, tic_tac_toe, quiz_duel) have no
    remaining code, tables, or seeds
[ ] Public matchmaking, private rooms with codes, friend invitations, room
    capacity limits, host starts
[ ] Server is the only authority for match state and results (S7); forged
    result submission returns 403
[ ] Competition mode: single elimination with 3rd-place match, top 3 recorded,
    Tournament Winner + Gaming Champion flairs awarded
[ ] Friend-group tournaments work through the same Competition entity
[ ] GameStat and leaderboard snapshots update on match completion

Personal
[ ] Friend search by name, request, accept, unfriend, block
[ ] DM creation dedupes; group chat supports add/remove/leave/title
[ ] Messages persist and are delivered in real time over Socket.IO

Discovery
[ ] Opt-in only; non-visible users never suggested (S16)
[ ] No score, no view count, no attractiveness ranking anywhere (S16)
[ ] Mutual reveal unlocks contact; block and report available on every card
[ ] No UI copy says "dating"

Cross-cutting
[ ] pnpm typecheck && pnpm lint && pnpm test && pnpm check:invariants && pnpm smoke
    all pass
[ ] All Playwright critical paths pass
[ ] Every invariant in docs/rules/ has a test
[ ] No new dependency without an ADR
[ ] docs/data-model.md matches the schema exactly
[ ] docs/plans/active/current.md reflects the final state
[ ] Every TODO(DEBT-*) has a row in docs/tech-debt.md

## Anti-goals
- Do not add features outside this prompt's scope. If something is missing,
  stop and ask rather than inventing.
- Do not add a dependency without an ADR (chess.js is expected; add ADR-0014
  for it before using it).
- Do not weaken an invariant to make a test pass.
- Do not refactor outside the current phase's spec Affected areas.
- Do not build the "future modules" list (clubs, marketplace, lost & found,
  calendar, notifications, project showcase, inter-branch tournaments) — they
  are ADR-0010 placeholders, not part of this build.
- Do not use the word "dating" in UI. Do not add a compatibility score. Do
  not add profile view counts.

## Reporting at the end of each phase
Report exactly:
  Phase N status: DONE | BLOCKED
  Files created (count + key paths by layer)
  Files changed (count + key paths)
  Tests added (unit / integration / e2e)
  Invariants touched (S-ids, DI rules)
  ADRs added this phase (if any)
  Decisions made (any D* closed, any defaults chosen)
  Deviations from the spec (list or "none")
  Blockers for the next phase (list or "none")
  Commands run and their exit codes