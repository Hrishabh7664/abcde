# Data contracts

## Phase 1 PostgreSQL schema

IDs are strings. College.emailDomain and User(collegeId, email) are unique.
User.ver defaults to 0 and createdAt to the insertion time. UserRole has a
composite primary key. StudentProfile.userId is its primary key. bio and avatarUrl are nullable.

- College(id, name, emailDomain)
- User(id, collegeId, email, passwordHash, ver, `emailVerifiedAt: DateTime?`, createdAt)
  - `emailVerifiedAt` starts null and is optional for access. An ADMIN sets it via `POST /api/admin/users/:id/verify-email` after checking enrollment records. A future OTP flow may also set it.
  - Increment `ver` to revoke sessions.
- UserRole(userId, role) with STUDENT assigned at signup
- StudentProfile(userId, fullName, branch, admissionYear, division, bio, avatarUrl, secretName?, secretNameCollegeId?)
  - branch: canonical code from packages/shared BRANCH_CODES (it | ce | ecs | aids | mca)
  - admissionYear: integer, ADMISSION_YEAR_MIN..currentAcademicYearStart
  - academicYear (1–4 UG, 1–2 MCA) derived from admissionYear + today; never stored
    except as a snapshot on entities that need it for visibility scoping

Store branch as a String and division as VARCHAR(4). Migration 0002 enforces the branch list. Academic year
rolls over July 1 UTC per [ADR-0016](adr/0016-branch-codes-and-program-durations.md).

## Phase 2 Feed

- Post(id, collegeId, authorId, communityId?, type, visibility, branch, academicYear, division, isAnonymous, aliasId?, title?, body, score, commentCount, status, createdAt, editedAt?, deletedAt?). Snapshot academic year, branch and division at creation. Division combines all three.
- Comment(id, postId, parentId?, authorId, isAnonymous, aliasId?, body, score, createdAt, deletedAt?). Replies inherit post access.
- AnonymousAlias(id, threadKey, authorId, displayName) unique per post and author and per thread/displayName. New random aliases use curated adjective/noun pairs. Existing aliases are immutable. Secret name posts snapshot the selected name per ADR-0024.
- StudentProfile secretName is optional, 3–20 ASCII letters, digits or underscores. The college-scoped raw and case-folded unique indexes use secretNameCollegeId. Both fields are set/cleared together, with claims serialized on College. No secret names are exposed on other profiles.
- Vote(userId, targetType, targetId, value) keyed by voter and target, value is +1 or -1.
- PollOption(id, postId, label, order) ordered per post. PollVote(postId, optionId, userId) references the matching pair and permits one choice per post and voter.
- Bookmark(userId, postId, deletedAt?) keyed by user and post.
- Attachment(postId, bytes?) uses local bytes or private storage keyed by post.
- Report(id, reporterId, targetType, targetId, reason, note?, status, createdAt) and AuditLog(id, collegeId, actorId, action, targetId, createdAt) append together.

## Phase 3 Communities

- Community(id, collegeId, kind, name, description, slug, visibility, isAutoJoin, createdById?). Unique (collegeId, slug). Enrollment creates PRIVATE college, branch, admission cohort and division groups. A division key includes branch and cohort. PUBLIC groups retain their creator across membership changes.
- CommunityMember(communityId, userId, role, joinedAt, leftAt?). Primary key (communityId, userId). Active members have null leftAt. Rejoining restores the same row. Enrollment manages academic memberships.
- Community posts require membership on reads and writes and stay outside the general timeline. Owner removal sets deletedAt and REMOVED and records the reason in AuditLog.

## Phase 4 Confessions
Post.type gains CONFESSION. Require an anonymous alias, college scope, no title or community and text only. Index collegeId, type, status and createdAt for the rolling daily winner. Reuse Comment, Vote, Report and AuditLog.

## Phase 5 College Corner

- QuestionMeta(postId PK/FK, status, resolvedAt?, isOfficial) extends a titled, college-visible QUESTION. Only RESOLVED has a resolution timestamp. isOfficial records whether a representative has responded.
- OfficialResponse(id, postId FK, repUserId FK, body, isVerified, createdAt). Verified representative replies stay separate from student comments. Responses and status transitions append AuditLog rows.
- CornerSnapshot(collegeId FK, day, rankings JSON, updatedAt) keyed by college and UTC day. Refresh on leaderboard reads, retaining prior days. Store up to 50 post IDs with SQL rank and support (net votes + student comment count). Break ties by creation time, then ID, both descending.

## Phase 6 Tech Club
TechClubPost(id, collegeId, authorId, title, body, createdAt, deletedAt?). College-scoped active posts. Markdown source is rendered safely per ADR-0022. Writes require MAINTAINER; ADMIN grants that role to existing students. Mutations and grants append AuditLog.

## Recognition (Phase 7, ADR-0020)
- StudentAcademicSelfReport(userId PK/FK, sgpa Decimal(4,2), semester Int?, reportedAt, updatedAt). One upsertable, non-authoritative row per user.
  Implementation note: use Decimal(4,2) with a 0.00–10.00 check because the proposed Decimal(3,2) cannot represent 10.00.
- Extend StudentProfile with showSgpaOnProfile Boolean default false.
- Badge(id, key unique, name, description, icon). Six seeded keys per spec 013.
- UserBadge(userId, badgeId, awardedAt, source, periodKey) composite primary key; empty string represents no period. Cascade on user delete.
- AcademicRecord(id, userId, semester, gpaOrPercent Decimal(4,2), verifiedById, verifiedAt), unique (userId,semester). GPA and semester checked in SQL. Latest verifiedAt takes precedence, then semester and ID. Snapshots include verified Boolean.

## Phase 7B
- HelpfulMark(userId, commentId, createdAt) composite primary key, cascade on user or comment deletion. Marks inherit post visibility. Self-marks forbidden.
- LeaderboardSnapshot(id, collegeId, board, userId, value Decimal(10,4), rank, verified, computedAt), unique (board,userId), indexed by (collegeId,board,rank). Current top 50 per board, replaced in one transaction. Academic branches and years have distinct keys.
- AuditLog gains optional targetType and reason. Job award audit targetId encodes the composite UserBadge key. Lifetime awards use empty periodKey, are additive, and exclude self-reported academic eligibility.
- Gaming board derives from GameStat wins. Community scoring excludes anonymous and deleted content.

## Phase 8a-S1 Gaming
- Game(id, key unique, name, minPlayers, maxPlayers, modes, available, comingSoon). Seed five games; chess alone is available. Seeded capacities: chess 2, 2D Tanks 10, Slither 40, Paper.io 40 and Mini Militia 0. The API permits capacity-valid waiting rooms for future games; joining and starting them stays unavailable until their engine phase.
- GameRoom(id, collegeId, gameId, hostId, code?, visibility, capacity, status, settings, createdAt). Index by college/game/status/visibility/time; unique active private code.
- RoomMember(roomId,userId,team?,ready,joinedAt,leftAt?) uses a composite PK. Active membership has null leftAt.
- Match(id,roomId,gameId,competitionId?,status,winnerUserId?,winnerTeam?,startedAt,endedAt?,reason?). One active match per room. MatchParticipant(matchId,userId,team?,score,result?,stats) has composite PK. Pending results are null.
- GameStat(userId,gameId,played,wins,losses,draws,highScore,updatedAt) uses composite PK. Completion updates match, participants, stats and room together. Draw scores persist as integer zero; engine scores remain 0.5.
- Competition(id,collegeId,gameId,format,status,createdById,scope,createdAt); CompetitionMatch(id,competitionId,round,slot,isThirdPlace,matchId?,winnerNextMatchId? (physical nextMatchId),winnerNextSlot?,loserNextMatchId?,loserNextSlot?,playerAId?,playerBId?,winnerId?,drawCount default 0,resolvedAt?) unique competition/round/slot/isThirdPlace. CompetitionPlacement(id unique,competitionId,userId,place) keyed by competition/user; place is 1–3 and not unique. ADR-0026 defines byes, draws and standings.
- GameRoom adds autoStart and isCompetitionMatch (false by default); code-less private rooms require both flags and fixed participants. Match gains WAITING status and competitionProcessedAt nullable; only active matches can finish, and the separate advancement transaction marks the terminal match processed.
- FriendRequest(id,fromUserId,toUserId,status,createdAt) unique directional pair; Friendship(userAId,userBId,createdAt) ordered composite PK. Scope accepted friends by college. See ADR-0025.

## Later phases
Snapshot audience keys on writes. Store anonymous authors privately and constrain
AnonymousAlias by threadKey and authorId.

Review [transaction and deletion rules](rules/data-integrity.md) before queries.
