# ADR-0002: Stack and repo shape

## Context
HTTP and long-lived sockets have different lifetimes.

## Decision
Use a pnpm workspace with Next.js App Router, TypeScript and Tailwind in apps/web, Node and Socket.IO in apps/realtime, PostgreSQL via Prisma, packages/shared for Zod contracts and packages/game-engine for pure rules.

## Consequences
Deploy processes separately and test shared contracts in both.
