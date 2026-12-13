-- Convert driver-related enum labels from UPPER_SNAKE to Pascal_Snake
-- (e.g. PENDING -> Pending, NATIONAL_ID -> National_Id).
-- Postgres cannot rename enum values in place for multi-value changes, so
-- each type is recreated and columns are migrated with explicit mappings.

-- 1) driver_verification_status: PENDING/APPROVED/REJECTED -> Pending/Approved/Rejected
CREATE TYPE "public"."driver_verification_status_new" AS ENUM ('Pending', 'Approved', 'Rejected');
ALTER TABLE "public"."drivers" ALTER COLUMN "verificationStatus" DROP DEFAULT;
ALTER TABLE "public"."driver_documents" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."drivers"
  ALTER COLUMN "verificationStatus" TYPE "public"."driver_verification_status_new"
  USING (CASE "verificationStatus"::text
    WHEN 'PENDING' THEN 'Pending'
    WHEN 'APPROVED' THEN 'Approved'
    WHEN 'REJECTED' THEN 'Rejected'
    ELSE "verificationStatus"::text END)::"public"."driver_verification_status_new";
ALTER TABLE "public"."driver_documents"
  ALTER COLUMN "status" TYPE "public"."driver_verification_status_new"
  USING (CASE "status"::text
    WHEN 'PENDING' THEN 'Pending'
    WHEN 'APPROVED' THEN 'Approved'
    WHEN 'REJECTED' THEN 'Rejected'
    ELSE "status"::text END)::"public"."driver_verification_status_new";
ALTER TABLE "public"."drivers" ALTER COLUMN "verificationStatus" SET DEFAULT 'Pending';
ALTER TABLE "public"."driver_documents" ALTER COLUMN "status" SET DEFAULT 'Pending';
DROP TYPE "public"."driver_verification_status";
ALTER TYPE "public"."driver_verification_status_new" RENAME TO "driver_verification_status";

-- 2) identity_document_type: NATIONAL_ID/PASSPORT/DRIVERS_LICENSE -> National_Id/Passport/Drivers_License
CREATE TYPE "public"."identity_document_type_new" AS ENUM ('National_Id', 'Passport', 'Drivers_License');
ALTER TABLE "public"."driver_documents"
  ALTER COLUMN "type" TYPE "public"."identity_document_type_new"
  USING (CASE "type"::text
    WHEN 'NATIONAL_ID' THEN 'National_Id'
    WHEN 'PASSPORT' THEN 'Passport'
    WHEN 'DRIVERS_LICENSE' THEN 'Drivers_License'
    ELSE "type"::text END)::"public"."identity_document_type_new";
DROP TYPE "public"."identity_document_type";
ALTER TYPE "public"."identity_document_type_new" RENAME TO "identity_document_type";

-- 3) driver_contact_type: REFEREE/GUARANTOR -> Referee/Guarantor
CREATE TYPE "public"."driver_contact_type_new" AS ENUM ('Referee', 'Guarantor');
ALTER TABLE "public"."driver_contacts"
  ALTER COLUMN "type" TYPE "public"."driver_contact_type_new"
  USING (CASE "type"::text
    WHEN 'REFEREE' THEN 'Referee'
    WHEN 'GUARANTOR' THEN 'Guarantor'
    ELSE "type"::text END)::"public"."driver_contact_type_new";
DROP TYPE "public"."driver_contact_type";
ALTER TYPE "public"."driver_contact_type_new" RENAME TO "driver_contact_type";

-- 4) weekly_refund_status: PENDING/CONFIRMED/REJECTED -> Pending/Confirmed/Rejected
CREATE TYPE "public"."weekly_refund_status_new" AS ENUM ('Pending', 'Confirmed', 'Rejected');
ALTER TABLE "public"."weekly_refunds" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."weekly_refunds"
  ALTER COLUMN "status" TYPE "public"."weekly_refund_status_new"
  USING (CASE "status"::text
    WHEN 'PENDING' THEN 'Pending'
    WHEN 'CONFIRMED' THEN 'Confirmed'
    WHEN 'REJECTED' THEN 'Rejected'
    ELSE "status"::text END)::"public"."weekly_refund_status_new";
ALTER TABLE "public"."weekly_refunds" ALTER COLUMN "status" SET DEFAULT 'Pending';
DROP TYPE "public"."weekly_refund_status";
ALTER TYPE "public"."weekly_refund_status_new" RENAME TO "weekly_refund_status";
