-- Rollback: redeploy the previous app, keep questions and official replies, repair forward.
-- CreateEnum
CREATE TYPE "QuestionStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESPONSE_RECEIVED', 'RESOLVED');

-- CreateTable
CREATE TABLE "QuestionMeta" (
    "postId" TEXT NOT NULL,
    "status" "QuestionStatus" NOT NULL DEFAULT 'OPEN',
    CONSTRAINT "resolution_timestamp" CHECK (("status" = 'RESOLVED') = ("resolvedAt" IS NOT NULL)),
    "resolvedAt" TIMESTAMP(3),
    "isOfficial" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "QuestionMeta_pkey" PRIMARY KEY ("postId")
);

-- CreateTable
CREATE TABLE "OfficialResponse" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "repUserId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isVerified" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficialResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CornerSnapshot" (
    "collegeId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "rankings" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CornerSnapshot_pkey" PRIMARY KEY ("collegeId","day")
);

-- CreateIndex
CREATE INDEX "QuestionMeta_status_idx" ON "QuestionMeta"("status");

-- CreateIndex
CREATE INDEX "OfficialResponse_postId_createdAt_idx" ON "OfficialResponse"("postId", "createdAt");

-- AddForeignKey
ALTER TABLE "QuestionMeta" ADD CONSTRAINT "QuestionMeta_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialResponse" ADD CONSTRAINT "OfficialResponse_postId_fkey" FOREIGN KEY ("postId") REFERENCES "QuestionMeta"("postId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialResponse" ADD CONSTRAINT "OfficialResponse_repUserId_fkey" FOREIGN KEY ("repUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CornerSnapshot" ADD CONSTRAINT "CornerSnapshot_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
