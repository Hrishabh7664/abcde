# Test plan

Use synthetic fixtures/factories only. Map each [S-rule](../rules/security-invariants.md)
to at least one test as its feature lands. Unit test services, serializers,
game-engine and Zod with Vitest. Integrate via a withRoute harness and test DB in Vitest.

## Playwright critical paths
- Allow and reject login by domain.
- Post, vote and comment.
- Verify anonymous authors hidden in API and DOM.
- Create and join a community.
- Search and accept friends, send DM and group messages.
- Join via private room code, finish match and reload stats.
- Advance four players through two matches and final, verify top three.
- Report, mark actioned and confirm audit row.
- Deny Tech Club student write and allow maintainer.
- Render top 50 with flair on each leaderboard tab.
