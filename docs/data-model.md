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

## Phase 2 Feed

- Post(id, collegeId, authorId, communityId?, type, visibility, branch, academicYear, division, isAnonymous, aliasId?, title?, body, score, commentCount, status, createdAt, editedAt?, deletedAt?). Snapshot academic year, branch and division at creation. Division combines all three.
- Comment(id, postId, parentId?, authorId, isAnonymous, aliasId?, body, score, createdAt, deletedAt?). Replies inherit post access.
- AnonymousAlias(id, threadKey, authorId, displayName) unique per post and author.
- Vote(userId, targetType, targetId, value) keyed by voter and target, value is +1 or -1.
- PollOption(id, postId, label, order) ordered per post. PollVote(postId, optionId, userId) references the matching pair and permits one choice per post and voter.
- Bookmark(userId, postId, deletedAt?) keyed by user and post.
- Attachment(postId, bytes?) uses local bytes or private storage keyed by post.
- Report(id, reporterId, targetType, targetId, reason, note?, status, createdAt) and AuditLog(id, collegeId, actorId, action, targetId, createdAt) append together.

## Phase 3 Communities

- Community(id, collegeId, kind, name, description, slug, visibility, isAutoJoin, createdById?). Unique (collegeId, slug). Enrollment creates PRIVATE college, branch, admission cohort and division groups. A division key includes branch and cohort. PUBLIC groups retain their creator across membership changes.
- CommunityMember(communityId, userId, role, joinedAt, leftAt?). Primary key (communityId, userId). Active members have null leftAt. Rejoining restores the same row. Enrollment manages academic memberships.
- Community posts require membership on reads and writes and stay outside the general timeline. Owner removal sets deletedAt and REMOVED and records the reason in AuditLog.

## Later phases
Snapshot audience keys on writes. Store anonymous authors privately and constrain
AnonymousAlias by threadKey and authorId.

Entity | Proposed unique key
---|---
RoomMember | roomId, userId
Friendship | ordered pair of user IDs
GameStat | userId, gameId
UserBadge | userId, badgeId, periodKey (including unperiodized awards)

Review [transaction and deletion rules](rules/data-integrity.md) before queries.
