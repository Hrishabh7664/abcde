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
- StudentProfile(userId, fullName, branch, admissionYear, division, bio, avatarUrl)
  - branch: canonical code from packages/shared BRANCH_CODES (it | ce | ecs | aids | mca)
  - admissionYear: integer, ADMISSION_YEAR_MIN..currentAcademicYearStart
  - academicYear (1–4 UG, 1–2 MCA) derived from admissionYear + today; never stored
    except as a snapshot on entities that need it for visibility scoping

Store branch as a String and division as VARCHAR(4). Migration 0002 enforces the branch list. Academic year
rolls over July 1 UTC per [ADR-0016](adr/0016-branch-codes-and-program-durations.md).

## Later phases
Snapshot audience keys on writes. Store anonymous authors privately and constrain
AnonymousAlias by threadKey and authorId.

Entity | Proposed unique key
---|---
Vote | userId, targetType, targetId
PollVote | userId, pollId
Bookmark | userId, targetType, targetId
CommunityMember | communityId, userId
RoomMember | roomId, userId
Friendship | ordered pair of user IDs
GameStat | userId, gameId
UserBadge | userId, badgeId, periodKey (including unperiodized awards)

Review [transaction and deletion rules](rules/data-integrity.md) before queries.
