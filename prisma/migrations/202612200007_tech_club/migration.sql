-- Rollback: restore the previous app and retain all TechClubPost rows for forward repair.
-- CreateTable
CREATE TABLE "TechClubPost" (
    "id" TEXT NOT NULL,
    "collegeId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "TechClubPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TechClubPost_collegeId_deletedAt_createdAt_id_idx" ON "TechClubPost"("collegeId", "deletedAt", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "TechClubPost" ADD CONSTRAINT "TechClubPost_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechClubPost" ADD CONSTRAINT "TechClubPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
