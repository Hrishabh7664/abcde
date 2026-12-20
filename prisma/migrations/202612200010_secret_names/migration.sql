-- Rollback: restore previous code, retain alias snapshots and optional name claims.
-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "secretName" VARCHAR(20),
ADD COLUMN     "secretNameCollegeId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "AnonymousAlias_threadKey_displayName_key" ON "AnonymousAlias"("threadKey", "displayName");

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_secretNameCollegeId_secretName_key" ON "StudentProfile"("secretNameCollegeId", "secretName");
CREATE UNIQUE INDEX "StudentProfile_secretName_casefold_key" ON "StudentProfile" ("secretNameCollegeId",lower("secretName")) WHERE "secretName" IS NOT NULL;
ALTER TABLE "StudentProfile" ADD CONSTRAINT secret_name_format CHECK (("secretName" IS NULL AND "secretNameCollegeId" IS NULL) OR ("secretName" IS NOT NULL AND "secretNameCollegeId" IS NOT NULL AND "secretName" ~ '^[a-zA-Z0-9_]{3,20}$'));
