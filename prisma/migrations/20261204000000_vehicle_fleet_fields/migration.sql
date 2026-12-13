-- AlterTable
ALTER TABLE "vehicles"
  ADD COLUMN "name" TEXT,
  ADD COLUMN "category" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "images" TEXT[] NOT NULL DEFAULT '{}';
