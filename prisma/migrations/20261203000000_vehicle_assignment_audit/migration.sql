-- AlterTable
ALTER TABLE "public"."vehicle_assignments"
  ADD COLUMN "assignedById" UUID,
  ADD COLUMN "assignedByName" TEXT,
  ADD COLUMN "assignedAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "public"."vehicle_assignments"
  ADD CONSTRAINT "vehicle_assignments_assignedById_fkey"
  FOREIGN KEY ("assignedById") REFERENCES "public"."user_profiles"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
