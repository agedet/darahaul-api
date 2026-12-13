-- AlterEnum
ALTER TYPE "weekly_refund_status" ADD VALUE 'Disputed';

-- AlterTable
ALTER TABLE "weekly_refunds"
  ADD COLUMN "disputedAt" TIMESTAMP(3),
  ADD COLUMN "disputeReason" TEXT;
