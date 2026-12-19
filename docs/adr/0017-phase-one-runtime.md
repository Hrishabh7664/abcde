# ADR-0017: Phase one runtime and testing

## Context
Spec 001 needs reproducible web, socket and persistence boundaries with no real student data in tests.

## Decision
Use pnpm, TypeScript, Node types, Next.js and React with their types, Tailwind,
PostCSS and Autoprefixer. Use react-hook-form with its Zod resolver, Prisma
Client and CLI, argon2, jose, Zod, Redis, Socket.IO and its Redis adapter.
Use tsx for Node services and seeds, ESLint with typescript-eslint, Vitest,
Playwright and socket.io-client for quality checks. Use Prettier for formatting.
Use atomic User.ver changes on rotation and logout for single-session invalidation.
Use a process-local fixture repository only in isolated test mode.

## Consequences
Rotation invalidates earlier access tokens across devices. Socket activity must
recheck the session. Production requires Postgres, Redis and distinct secrets.
