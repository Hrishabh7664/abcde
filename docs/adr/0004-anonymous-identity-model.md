# ADR-0004: Anonymous identity

## Context
Thread continuity must preserve privacy.

## Decision
Store authorId privately and assign AnonymousAlias per threadKey and authorId. Strip identifying fields in serializers.

## Consequences
Test nested responses and audit privileged lookups.
