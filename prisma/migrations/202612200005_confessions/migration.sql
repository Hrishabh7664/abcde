-- Rollback: keep existing posts and the enum value, revert writers and repair forward.
ALTER TYPE "PostType" ADD VALUE 'CONFESSION';
CREATE INDEX "Post_collegeId_type_status_createdAt_idx" ON "Post" ("collegeId","type","status","createdAt");
ALTER TABLE "Post" ADD CONSTRAINT confession_shape CHECK (
 "type"::text <> 'CONFESSION' OR
 ("isAnonymous" AND "aliasId" IS NOT NULL AND "visibility"='COLLEGE' AND "communityId" IS NULL AND "title" IS NULL)
);
