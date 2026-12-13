-- Convert invitation_status from UPPER_SNAKE to Pascal_Snake
-- (PENDING/ACCEPTED/EXPIRED/REVOKED -> Pending/Accepted/Expired/Revoked).

CREATE TYPE "public"."invitation_status_new" AS ENUM ('Pending', 'Accepted', 'Expired', 'Revoked');
ALTER TABLE "public"."invitations" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."invitations"
  ALTER COLUMN "status" TYPE "public"."invitation_status_new"
  USING (CASE "status"::text
    WHEN 'PENDING' THEN 'Pending'
    WHEN 'ACCEPTED' THEN 'Accepted'
    WHEN 'EXPIRED' THEN 'Expired'
    WHEN 'REVOKED' THEN 'Revoked'
    ELSE "status"::text END)::"public"."invitation_status_new";
ALTER TABLE "public"."invitations" ALTER COLUMN "status" SET DEFAULT 'Pending';
DROP TYPE "public"."invitation_status";
ALTER TYPE "public"."invitation_status_new" RENAME TO "invitation_status";
