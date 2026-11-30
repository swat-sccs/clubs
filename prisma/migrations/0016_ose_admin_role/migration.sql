ALTER TABLE "AppUser"
  ADD COLUMN "isOseAdmin" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "AppUser_isOseAdmin_lastSignedInAt_idx"
  ON "AppUser"("isOseAdmin", "lastSignedInAt");
