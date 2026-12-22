-- AlterTable
ALTER TABLE "listing_events" ALTER COLUMN "changedById" DROP NOT NULL;

-- AlterTable
ALTER TABLE "listings" ADD COLUMN     "availableUntil" DATE;
