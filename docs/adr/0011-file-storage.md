# ADR-0011: File storage

## Context
Untrusted media needs validation outside the web runtime's local disk.

## Decision
Use private S3-compatible storage, scoped presigned URLs, MIME allowlisting, 5MB cap, SVG rejection and image re-encoding before release.

## Consequences
Test invalid content and expiry before enabling uploads.
