-- Rollback: redeploy previous code, retain helpful marks and snapshots for forward repair.
-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "reason" TEXT,
ADD COLUMN     "targetType" TEXT;

-- CreateTable
CREATE TABLE "HelpfulMark" (
    "userId" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HelpfulMark_pkey" PRIMARY KEY ("userId","commentId")
);

-- CreateTable
CREATE TABLE "LeaderboardSnapshot" (
    "id" TEXT NOT NULL,
    "collegeId" TEXT NOT NULL,
    "board" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "value" DECIMAL(10,4) NOT NULL,
    "rank" INTEGER NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeaderboardSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HelpfulMark_commentId_idx" ON "HelpfulMark"("commentId");

-- CreateIndex
CREATE INDEX "LeaderboardSnapshot_collegeId_board_rank_idx" ON "LeaderboardSnapshot"("collegeId", "board", "rank");

-- CreateIndex
CREATE INDEX "LeaderboardSnapshot_board_rank_idx" ON "LeaderboardSnapshot"("board", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardSnapshot_board_userId_key" ON "LeaderboardSnapshot"("board", "userId");

-- AddForeignKey
ALTER TABLE "HelpfulMark" ADD CONSTRAINT "HelpfulMark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HelpfulMark" ADD CONSTRAINT "HelpfulMark_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaderboardSnapshot" ADD CONSTRAINT "LeaderboardSnapshot_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaderboardSnapshot" ADD CONSTRAINT "LeaderboardSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
