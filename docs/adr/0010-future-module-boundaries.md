# ADR-0010: Future module boundaries

## Context
Optional features should be independently releasable.

## Decision
Place modules behind flags in isolated feature directories. Share contracts through packages/shared.

## Consequences
Review imports and test disabled routes.
