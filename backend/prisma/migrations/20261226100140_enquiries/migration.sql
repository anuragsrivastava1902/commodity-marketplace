-- CreateEnum
CREATE TYPE "EnquirySourceType" AS ENUM ('SUPPLY', 'REQUIREMENT');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('PENDING', 'RESPONDED', 'CLOSED');

-- CreateTable
CREATE TABLE "enquiries" (
    "id" UUID NOT NULL,
    "sourceType" "EnquirySourceType" NOT NULL,
    "listingId" UUID,
    "requirementId" UUID,
    "senderUserId" UUID NOT NULL,
    "senderOrganisationId" UUID,
    "receiverOrganisationId" UUID NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "message" TEXT,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'PENDING',
    "response" TEXT,
    "respondedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "closedByUserId" UUID,
    "pendingKey" TEXT,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "enquiries_pendingKey_key" ON "enquiries"("pendingKey");

-- CreateIndex
CREATE INDEX "enquiries_senderUserId_createdAt_idx" ON "enquiries"("senderUserId", "createdAt");

-- CreateIndex
CREATE INDEX "enquiries_receiverOrganisationId_status_createdAt_idx" ON "enquiries"("receiverOrganisationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "enquiries_listingId_idx" ON "enquiries"("listingId");

-- CreateIndex
CREATE INDEX "enquiries_requirementId_idx" ON "enquiries"("requirementId");

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "buy_requirements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_senderUserId_fkey" FOREIGN KEY ("senderUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_senderOrganisationId_fkey" FOREIGN KEY ("senderOrganisationId") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_receiverOrganisationId_fkey" FOREIGN KEY ("receiverOrganisationId") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_closedByUserId_fkey" FOREIGN KEY ("closedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Database rules: exactly one source, and it agrees with sourceType; the quantity is above 0.
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_one_source" CHECK (
  ("sourceType" = 'SUPPLY' AND "listingId" IS NOT NULL AND "requirementId" IS NULL)
  OR ("sourceType" = 'REQUIREMENT' AND "requirementId" IS NOT NULL AND "listingId" IS NULL)
);
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_quantity_positive" CHECK ("quantity" > 0);
