# ADR-0003: Authentication and domain allowlist

## Context
Campus membership and session revocation need central checks.

## Decision
Gate signup and login on ALLOWED_EMAIL_DOMAIN. Use 15m access JWTs and rotating 30d refresh in httpOnly Secure SameSite=Lax cookies. Check User.ver and enforce roles in services.

## Consequences
Version bumps invalidate sessions. Domain matching alone cannot establish mailbox ownership.
