# ADR-0024: Secret names for persistent anonymous identity

Status: Accepted
Supersedes: none (extends ADR-0004; per-thread random aliases remain
            the default)
Related: ADR-0004 (anonymous identity model)

## Context
ADR-0004 gave each anonymous post a per-thread alias so a user's
anonymous posts are not linkable across threads. Users have asked for
the opposite — a persistent pseudonym they can use for all their
anonymous posts, so they can build a reputation as e.g. "NightOwl"
without revealing their real identity. Both modes are useful: random
for throwaway comments, persistent for building a presence.

## Decision
1. StudentProfile gains a `secretName` field (String, nullable).
   Constraints:
     - Length 3-20 chars
     - Pattern [a-zA-Z0-9_]+ (no spaces, no punctuation)
     - Unique per college (case-insensitive comparison)
     - Cannot match any user's fullName (case-insensitive, spaces
       removed) — prevents impersonation of a non-anonymous user
   Normalization: store as entered; compare case-insensitively for
   uniqueness.

2. When a user with `secretName` set creates an anonymous post, they
   choose per post:
     - "Post with my secret name (NightOwl)" — uses the secret name
     - "Post as random anonymous" — per-thread random alias (existing
       behavior)
   If the user has no secretName set, only "Post as random anonymous"
   is available (current behavior unchanged).

3. Snapshot semantics: at post creation time, the alias record stores
   displayName = the user's secretName at that moment (for secret-name
   posts) or a freshly generated per-thread alias (for random posts).
   Changing or clearing `secretName` later does not rewrite past
   posts — each post's AnonymousAlias is immutable after creation.

4. Moderator de-anonymization (S13) is unchanged. Even with a secret
   name, authorId is stored on the post for moderation.

5. Secret name posts still go through the same serializer that strips
   authorId / email / profile links (S5). Only the displayName is
   substituted.

## Consequences
- Users can build persistent anonymous personas.
- Trade-off: a secret name is linkable across posts — that's the point.
  Users who want unlinkable posts continue to choose "random anonymous".
- Changes to a user's secret name only affect NEW posts.
- Uniqueness per college means two users cannot both be "NightOwl".
  First to claim wins; second gets a 409 CONFLICT.
- Changing secret name does not reset the uniqueness claim on the
  old name until a new claim takes it. In practice, releasing the old
  name on change is reasonable — implement as: on change, the old
  name is free for anyone to claim after the change.

## Scope
["prisma/schema.prisma", "docs/data-model.md",
 "apps/web/src/app/api/profile/**",
 "apps/web/src/app/api/posts/**",
 "apps/web/src/app/api/confessions/**",
 "apps/web/src/features/profile/**",
 "apps/web/src/features/feed/**",
 "apps/web/src/features/confessions/**",
 "packages/shared/src/anonymous.ts"]

## Implementation reconciliation
College-local uniqueness uses a nullable secretNameCollegeId alongside secretName, a raw compound unique key and a case-folded unique index. This satisfies college-local claims, including simultaneous requests. Claims are serialized on the College row. Random names use curated adjective/noun pairs with thread display-name uniqueness and collision retries. Existing alias rows remain immutable.
