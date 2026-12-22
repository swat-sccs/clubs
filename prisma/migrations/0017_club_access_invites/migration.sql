CREATE TABLE "ClubAccessInvite" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "studentUid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "ClubAccessRole" NOT NULL DEFAULT 'EDITOR',
    "invitedById" TEXT NOT NULL,
    "invitedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClubAccessInvite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClubAccessInvite_clubId_studentUid_key" ON "ClubAccessInvite"("clubId", "studentUid");
CREATE INDEX "ClubAccessInvite_studentUid_idx" ON "ClubAccessInvite"("studentUid");

ALTER TABLE "ClubAccessInvite" ADD CONSTRAINT "ClubAccessInvite_clubId_fkey"
  FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE;
