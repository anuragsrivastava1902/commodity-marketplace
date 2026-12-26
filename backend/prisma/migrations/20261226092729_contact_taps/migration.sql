-- CreateEnum
CREATE TYPE "ContactTapSource" AS ENUM ('LISTING', 'REQUIREMENT', 'SELLER');

-- CreateTable
CREATE TABLE "contact_taps" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sourceType" "ContactTapSource" NOT NULL,
    "listingId" UUID,
    "requirementId" UUID,
    "organisationId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_taps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_taps_listingId_createdAt_idx" ON "contact_taps"("listingId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_taps_requirementId_createdAt_idx" ON "contact_taps"("requirementId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_taps_organisationId_createdAt_idx" ON "contact_taps"("organisationId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_taps_userId_createdAt_idx" ON "contact_taps"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_taps_createdAt_idx" ON "contact_taps"("createdAt");

-- AddForeignKey
ALTER TABLE "contact_taps" ADD CONSTRAINT "contact_taps_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_taps" ADD CONSTRAINT "contact_taps_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_taps" ADD CONSTRAINT "contact_taps_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "buy_requirements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_taps" ADD CONSTRAINT "contact_taps_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Database rule: exactly one source is filled, and it agrees with sourceType.
ALTER TABLE "contact_taps" ADD CONSTRAINT "contact_taps_one_source" CHECK (
  ("sourceType" = 'LISTING' AND "listingId" IS NOT NULL AND "requirementId" IS NULL AND "organisationId" IS NULL)
  OR ("sourceType" = 'REQUIREMENT' AND "requirementId" IS NOT NULL AND "listingId" IS NULL AND "organisationId" IS NULL)
  OR ("sourceType" = 'SELLER' AND "organisationId" IS NOT NULL AND "listingId" IS NULL AND "requirementId" IS NULL)
);
