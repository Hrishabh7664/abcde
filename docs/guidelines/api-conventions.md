# API review

Use withRoute({auth,roles,schema,rateLimit}, handler) with packages/shared Zod schemas.
Return serialized DTOs only. Never expose raw Prisma models.
Use cursor pages of 20 by default, maximum 50, returning {data,nextCursor}.
Return {error:{code,message,fieldErrors?}} with AUTH_INVALID, FORBIDDEN,
NOT_FOUND, VALIDATION, RATE_LIMITED or CONFLICT. Test envelope and page boundaries.
