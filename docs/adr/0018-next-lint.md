# ADR-0018: Next.js lint checks

## Context
The standalone ESLint configuration checks TypeScript but misses App Router rules.
Windows application control also blocks Rollup's native module used by Vitest.

## Decision
Use @next/eslint-plugin-next in the workspace ESLint flat configuration.
Run TypeScript tests through Node's built-in test runner and the existing tsx loader.

## Consequences
Next.js checks run with pnpm lint and production builds. Unit tests avoid native
Rollup loading and run on Node 20. Browser tests remain in Playwright.
