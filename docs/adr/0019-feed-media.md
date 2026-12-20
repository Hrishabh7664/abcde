# ADR-0019 Feed media
Status: Accepted

Use sharp for bounded raster decoding and WebP re-encoding. Use aws4fetch for signed private S3 operations per ADR-0011. The authenticated read endpoint checks a short-lived viewer signature and current post visibility before redirecting to a presigned object. Local development and tests can use PostgreSQL bytes behind the same endpoint so no storage service is required. Production image writes require S3 configuration.
