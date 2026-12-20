# ADR-0021: Product rename from CampusHub to Guild

Status: Accepted
Supersedes: none (terminology change)

## Context
The product was called CampusHub from inception. The name changes to Guild.
ADRs 0001–0019 remain byte-identical historical records. Read CampusHub as Guild throughout those records.

## Decision
- Product name is Guild in UI, documentation, packages and deployment.
- The actual package scope was @campus/* (called @campushub/* in the proposal). Use @guild/*, including the formerly unscoped web and realtime apps.
- Replace access and refresh cookies (ch_at and ch_rt in the proposal) with gu_at and gu_rt. Token kinds and lifetimes remain unchanged.
- Move development and test connections from the campushub_dev and campushub_test schemas to dedicated guild_dev and guild_test databases.
- Retain Campus Elite as confirmed by the product owner.

## Consequences
Existing sessions end. The developer creates fresh databases, updates local URLs and runs setup to migrate and seed them. Keep the old data intact. API paths and GitHub repository name remain unchanged. The Railway project will be Guild.

## Scope
Workspace packages, applications, docs, local tooling, Prisma and deployment configuration.
