-- Driver onboarding, verification, documents, contacts and weekly refunds
-- Scoped to the "public" schema only (auth schema is managed externally).

CREATE TYPE "public"."driver_verification_status" AS ENUM ('Pending', 'Approved', 'Rejected');
CREATE TYPE "public"."identity_document_type" AS ENUM ('National_Id', 'Passport', 'Drivers_License');
CREATE TYPE "public"."driver_contact_type" AS ENUM ('Referee', 'Guarantor');
CREATE TYPE "public"."weekly_refund_status" AS ENUM ('Pending', 'Confirmed', 'Rejected');

ALTER TABLE "public"."drivers"
  ADD COLUMN "middleName" TEXT,
  ADD COLUMN "age" INTEGER,
  ADD COLUMN "gender" TEXT,
  ADD COLUMN "height" TEXT,
  ADD COLUMN "bloodGroup" TEXT,
  ADD COLUMN "passportPhotoUrl" TEXT,
  ADD COLUMN "verificationStatus" "public"."driver_verification_status" NOT NULL DEFAULT 'Pending',
  ADD COLUMN "onboardingSubmittedAt" TIMESTAMP(3),
  ADD COLUMN "verifiedAt" TIMESTAMP(3),
  ADD COLUMN "verifiedById" UUID,
  ADD COLUMN "rejectionReason" TEXT;

CREATE TABLE "public"."driver_documents" (
  "id" TEXT NOT NULL,
  "driverId" TEXT NOT NULL,
  "type" "public"."identity_document_type" NOT NULL,
  "documentNumber" TEXT,
  "issuingCountry" TEXT,
  "fileUrl" TEXT NOT NULL,
  "status" "public"."driver_verification_status" NOT NULL DEFAULT 'Pending',
  "rejectionReason" TEXT,
  "reviewedById" UUID,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "driver_documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."driver_contacts" (
  "id" TEXT NOT NULL,
  "driverId" TEXT NOT NULL,
  "type" "public"."driver_contact_type" NOT NULL,
  "fullName" TEXT NOT NULL,
  "phoneNumber" TEXT NOT NULL,
  "relationship" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "driver_contacts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."weekly_refunds" (
  "id" TEXT NOT NULL,
  "driverId" TEXT NOT NULL,
  "vehicleId" TEXT,
  "assignmentId" TEXT,
  "weekStartDate" TIMESTAMP(3) NOT NULL,
  "weekEndDate" TIMESTAMP(3) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "status" "public"."weekly_refund_status" NOT NULL DEFAULT 'Pending',
  "notes" TEXT,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmedAt" TIMESTAMP(3),
  "confirmedById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "weekly_refunds_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "weekly_refunds_driverId_weekStartDate_key" ON "public"."weekly_refunds"("driverId", "weekStartDate");

ALTER TABLE "public"."driver_documents"
  ADD CONSTRAINT "driver_documents_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "public"."drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "driver_documents_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "public"."user_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "public"."driver_contacts"
  ADD CONSTRAINT "driver_contacts_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "public"."drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."weekly_refunds"
  ADD CONSTRAINT "weekly_refunds_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "public"."drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "weekly_refunds_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "weekly_refunds_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "public"."vehicle_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "weekly_refunds_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "public"."user_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "public"."drivers"
  ADD CONSTRAINT "drivers_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "public"."user_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
