-- Convert domain enums from UPPER_SNAKE to Pascal_Snake
-- (e.g. ACTIVE -> Active, FAULT_REPORTED -> Fault_Reported).
-- Each type is recreated and columns are migrated with explicit mappings.

-- 1) vehicle_status
CREATE TYPE "public"."vehicle_status_new" AS ENUM ('Active', 'Fault_Reported', 'At_Repair_Shop', 'Under_Diagnosis', 'Awaiting_Approval', 'Repair_In_Progress', 'Fixed', 'Ready_For_Pickup', 'Retired');
ALTER TABLE "public"."vehicles" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."vehicles"
  ALTER COLUMN "status" TYPE "public"."vehicle_status_new"
  USING (CASE "status"::text
    WHEN 'ACTIVE' THEN 'Active'
    WHEN 'FAULT_REPORTED' THEN 'Fault_Reported'
    WHEN 'AT_REPAIR_SHOP' THEN 'At_Repair_Shop'
    WHEN 'UNDER_DIAGNOSIS' THEN 'Under_Diagnosis'
    WHEN 'AWAITING_APPROVAL' THEN 'Awaiting_Approval'
    WHEN 'REPAIR_IN_PROGRESS' THEN 'Repair_In_Progress'
    WHEN 'FIXED' THEN 'Fixed'
    WHEN 'READY_FOR_PICKUP' THEN 'Ready_For_Pickup'
    WHEN 'RETIRED' THEN 'Retired'
    ELSE "status"::text END)::"public"."vehicle_status_new";
ALTER TABLE "public"."vehicles" ALTER COLUMN "status" SET DEFAULT 'Active';
DROP TYPE "public"."vehicle_status";
ALTER TYPE "public"."vehicle_status_new" RENAME TO "vehicle_status";

-- 2) assignment_status
CREATE TYPE "public"."assignment_status_new" AS ENUM ('Active', 'Ended', 'Reassigned');
ALTER TABLE "public"."vehicle_assignments" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."vehicle_assignments"
  ALTER COLUMN "status" TYPE "public"."assignment_status_new"
  USING (CASE "status"::text
    WHEN 'ACTIVE' THEN 'Active'
    WHEN 'ENDED' THEN 'Ended'
    WHEN 'REASSIGNED' THEN 'Reassigned'
    ELSE "status"::text END)::"public"."assignment_status_new";
ALTER TABLE "public"."vehicle_assignments" ALTER COLUMN "status" SET DEFAULT 'Active';
DROP TYPE "public"."assignment_status";
ALTER TYPE "public"."assignment_status_new" RENAME TO "assignment_status";

-- 3) deposit_status
CREATE TYPE "public"."deposit_status_new" AS ENUM ('Pending', 'Confirmed', 'Rejected');
ALTER TABLE "public"."deposits" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."deposits"
  ALTER COLUMN "status" TYPE "public"."deposit_status_new"
  USING (CASE "status"::text
    WHEN 'PENDING' THEN 'Pending'
    WHEN 'CONFIRMED' THEN 'Confirmed'
    WHEN 'REJECTED' THEN 'Rejected'
    ELSE "status"::text END)::"public"."deposit_status_new";
ALTER TABLE "public"."deposits" ALTER COLUMN "status" SET DEFAULT 'Pending';
DROP TYPE "public"."deposit_status";
ALTER TYPE "public"."deposit_status_new" RENAME TO "deposit_status";

-- 4) repair_status
CREATE TYPE "public"."repair_status_new" AS ENUM ('Reported', 'At_Shop', 'Diagnosed', 'Awaiting_Approval', 'Approved', 'In_Progress', 'Fixed', 'Picked_Up', 'Rejected');
ALTER TABLE "public"."repairs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."repairs"
  ALTER COLUMN "status" TYPE "public"."repair_status_new"
  USING (CASE "status"::text
    WHEN 'REPORTED' THEN 'Reported'
    WHEN 'AT_SHOP' THEN 'At_Shop'
    WHEN 'DIAGNOSED' THEN 'Diagnosed'
    WHEN 'AWAITING_APPROVAL' THEN 'Awaiting_Approval'
    WHEN 'APPROVED' THEN 'Approved'
    WHEN 'IN_PROGRESS' THEN 'In_Progress'
    WHEN 'FIXED' THEN 'Fixed'
    WHEN 'PICKED_UP' THEN 'Picked_Up'
    WHEN 'REJECTED' THEN 'Rejected'
    ELSE "status"::text END)::"public"."repair_status_new";
ALTER TABLE "public"."repairs" ALTER COLUMN "status" SET DEFAULT 'Reported';
DROP TYPE "public"."repair_status";
ALTER TYPE "public"."repair_status_new" RENAME TO "repair_status";

-- 5) expense_status
CREATE TYPE "public"."expense_status_new" AS ENUM ('Pending', 'Approved', 'Rejected', 'Paid');
ALTER TABLE "public"."expenses" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."expenses"
  ALTER COLUMN "status" TYPE "public"."expense_status_new"
  USING (CASE "status"::text
    WHEN 'PENDING' THEN 'Pending'
    WHEN 'APPROVED' THEN 'Approved'
    WHEN 'REJECTED' THEN 'Rejected'
    WHEN 'PAID' THEN 'Paid'
    ELSE "status"::text END)::"public"."expense_status_new";
ALTER TABLE "public"."expenses" ALTER COLUMN "status" SET DEFAULT 'Pending';
DROP TYPE "public"."expense_status";
ALTER TYPE "public"."expense_status_new" RENAME TO "expense_status";
