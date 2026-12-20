# ADR-0023 College-scoped current rankings
Status: Accepted
Amends ADR-0008 for Phase 7B.

Rank SQL results per college and replace the current board rows inside one transaction. Verified academic data uses latest verifiedAt, with semester as deterministic tie breaker. Rank verified candidates independently for badges. Use the Phase 7A empty lifetime period key. Anonymous posts and anonymous comments cannot earn public community recognition. Automatic grants are additive and audited using the composite UserBadge key. No gaming table is introduced until Phase 8; the job checks for GameStat and can read authoritative wins when available.
