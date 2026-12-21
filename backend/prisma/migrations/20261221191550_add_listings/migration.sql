-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PARTIALLY_FULFILLED', 'SOLD', 'EXPIRED', 'CANCELLED');

-- CreateTable
CREATE TABLE "listings" (
    "id" UUID NOT NULL,
    "organisationId" UUID NOT NULL,
    "commodityId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "quantityTotal" DECIMAL(14,3) NOT NULL,
    "quantityAvailable" DECIMAL(14,3) NOT NULL,
    "pricePerUnit" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_attributes" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "attributeId" UUID NOT NULL,
    "numberValue" DECIMAL(14,4),
    "choiceValue" TEXT,

    CONSTRAINT "listing_attributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_events" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "fromStatus" "ListingStatus",
    "toStatus" "ListingStatus" NOT NULL,
    "changedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "listings_organisationId_createdAt_idx" ON "listings"("organisationId", "createdAt");

-- CreateIndex
CREATE INDEX "listings_commodityId_status_idx" ON "listings"("commodityId", "status");

-- CreateIndex
CREATE INDEX "listings_status_idx" ON "listings"("status");

-- CreateIndex
CREATE INDEX "listings_locationId_idx" ON "listings"("locationId");

-- CreateIndex
CREATE INDEX "listing_attributes_attributeId_idx" ON "listing_attributes"("attributeId");

-- CreateIndex
CREATE UNIQUE INDEX "listing_attributes_listingId_attributeId_key" ON "listing_attributes"("listingId", "attributeId");

-- CreateIndex
CREATE INDEX "listing_events_listingId_createdAt_idx" ON "listing_events"("listingId", "createdAt");

-- CreateIndex
CREATE INDEX "listing_events_changedById_idx" ON "listing_events"("changedById");

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_commodityId_fkey" FOREIGN KEY ("commodityId") REFERENCES "commodities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_attributes" ADD CONSTRAINT "listing_attributes_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_attributes" ADD CONSTRAINT "listing_attributes_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "commodity_attributes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_events" ADD CONSTRAINT "listing_events_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_events" ADD CONSTRAINT "listing_events_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Check rules. Prisma cannot describe them, so they are written here by hand.
-- A listing: a real quantity, never more available than listed, and a real price.
ALTER TABLE "listings"
  ADD CONSTRAINT "listings_quantity_total_positive" CHECK ("quantityTotal" > 0),
  ADD CONSTRAINT "listings_quantity_available_not_negative" CHECK ("quantityAvailable" >= 0),
  ADD CONSTRAINT "listings_quantity_available_within_total" CHECK ("quantityAvailable" <= "quantityTotal"),
  ADD CONSTRAINT "listings_price_positive" CHECK ("pricePerUnit" > 0);

-- A listing value is a number OR a choice, never both and never none.
ALTER TABLE "listing_attributes"
  ADD CONSTRAINT "listing_attributes_one_value" CHECK (("numberValue" IS NULL) <> ("choiceValue" IS NULL));
