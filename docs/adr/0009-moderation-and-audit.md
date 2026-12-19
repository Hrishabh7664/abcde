# ADR-0009: Moderation and audit

## Context
Anonymous reports require accountable handling.

## Decision
Append AuditLog entries for reports and actions. Require MODERATOR or ADMIN and a recorded reason before internal identity access.

## Consequences
Deny lookup on audit failure and keep identity out of client responses.
