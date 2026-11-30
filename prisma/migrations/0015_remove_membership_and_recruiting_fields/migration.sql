ALTER TABLE "Club"
  DROP CONSTRAINT IF EXISTS "Club_membershipProcess_check",
  DROP CONSTRAINT IF EXISTS "Club_recruitingCycle_check",
  DROP COLUMN IF EXISTS "isAcceptingMembers",
  DROP COLUMN IF EXISTS "membershipProcess",
  DROP COLUMN IF EXISTS "recruitingCycle";

ALTER TABLE "ClubCreationRequest"
  DROP CONSTRAINT IF EXISTS "ClubCreationRequest_membershipProcess_check",
  DROP CONSTRAINT IF EXISTS "ClubCreationRequest_recruitingCycle_check",
  DROP COLUMN IF EXISTS "isAcceptingMembers",
  DROP COLUMN IF EXISTS "membershipProcess",
  DROP COLUMN IF EXISTS "recruitingCycle";
