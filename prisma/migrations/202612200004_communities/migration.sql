-- Rollback: preserve memberships and posts, restore prior code and repair forward.
-- CreateEnum
CREATE TYPE "CommunityKind" AS ENUM ('ACADEMIC', 'BRANCH', 'YEAR', 'DIVISION', 'PUBLIC', 'TECH_CLUB');

-- CreateEnum
CREATE TYPE "CommunityVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "CommunityRole" AS ENUM ('OWNER', 'MEMBER');

-- AlterTable
ALTER TABLE "Community" ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "isAutoJoin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "kind" "CommunityKind" NOT NULL DEFAULT 'PUBLIC',
ADD COLUMN     "visibility" "CommunityVisibility" NOT NULL DEFAULT 'PRIVATE';

-- AlterTable
ALTER TABLE "CommunityMember" ADD COLUMN     "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "leftAt" TIMESTAMP(3),
ADD COLUMN     "role" "CommunityRole" NOT NULL DEFAULT 'MEMBER';

-- AddForeignKey
ALTER TABLE "Community" ADD CONSTRAINT "Community_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
