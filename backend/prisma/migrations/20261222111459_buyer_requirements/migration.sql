-- CreateEnum
CREATE TYPE "RequirementStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CLOSED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RequirementFrequency" AS ENUM ('ONE_TIME', 'DAILY', 'WEEKLY', 'MONTHLY');

-- CreateTable
CREATE TABLE "buy_requirements" (
    "id" UUID NOT NULL,
    "organisationId" UUID NOT NULL,
    "commodityId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "frequency" "RequirementFrequency" NOT NULL,
    "expectedPricePerUnit" DECIMAL(12,2),
    "description" TEXT,
    "status" "RequirementStatus" NOT NULL DEFAULT 'ACTIVE',
    "validUntil" DATE NOT NULL,
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "buy_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buy_requirement_attributes" (
    "id" UUID NOT NULL,
    "requirementId" UUID NOT NULL,
    "attributeId" UUID NOT NULL,
    "minValue" DECIMAL(14,4),
    "maxValue" DECIMAL(14,4),
    "acceptedChoices" TEXT[],

    CONSTRAINT "buy_requirement_attributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buy_requirement_events" (
    "id" UUID NOT NULL,
    "requirementId" UUID NOT NULL,
    "fromStatus" "RequirementStatus",
    "toStatus" "RequirementStatus" NOT NULL,
    "changedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "buy_requirement_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "buy_requirements_organisationId_createdAt_idx" ON "buy_requirements"("organisationId", "createdAt");

-- CreateIndex
CREATE INDEX "buy_requirements_commodityId_status_idx" ON "buy_requirements"("commodityId", "status");

-- CreateIndex
CREATE INDEX "buy_requirements_status_postedAt_idx" ON "buy_requirements"("status", "postedAt");

-- CreateIndex
CREATE INDEX "buy_requirements_locationId_idx" ON "buy_requirements"("locationId");

-- CreateIndex
CREATE INDEX "buy_requirement_attributes_attributeId_idx" ON "buy_requirement_attributes"("attributeId");

-- CreateIndex
CREATE UNIQUE INDEX "buy_requirement_attributes_requirementId_attributeId_key" ON "buy_requirement_attributes"("requirementId", "attributeId");

-- CreateIndex
CREATE INDEX "buy_requirement_events_requirementId_createdAt_idx" ON "buy_requirement_events"("requirementId", "createdAt");

-- CreateIndex
CREATE INDEX "buy_requirement_events_changedById_idx" ON "buy_requirement_events"("changedById");

-- AddForeignKey
ALTER TABLE "buy_requirements" ADD CONSTRAINT "buy_requirements_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buy_requirements" ADD CONSTRAINT "buy_requirements_commodityId_fkey" FOREIGN KEY ("commodityId") REFERENCES "commodities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buy_requirements" ADD CONSTRAINT "buy_requirements_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buy_requirement_attributes" ADD CONSTRAINT "buy_requirement_attributes_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "buy_requirements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buy_requirement_attributes" ADD CONSTRAINT "buy_requirement_attributes_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "commodity_attributes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buy_requirement_events" ADD CONSTRAINT "buy_requirement_events_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "buy_requirements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buy_requirement_events" ADD CONSTRAINT "buy_requirement_events_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Check rules (Prisma cannot write these). The service checks the same things first and gives
-- friendly errors; these are the last safety.
ALTER TABLE "buy_requirements"
  ADD CONSTRAINT "buy_requirements_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "buy_requirements_price_positive"
    CHECK ("expectedPricePerUnit" IS NULL OR "expectedPricePerUnit" > 0);

-- A NUMBER need has a minimum and/or a maximum (min not above max) and no choices. A CHOICE need
-- has at least one accepted choice and no numbers.
ALTER TABLE "buy_requirement_attributes"
  ADD CONSTRAINT "buy_requirement_attributes_shape" CHECK (
    (
      ("minValue" IS NOT NULL OR "maxValue" IS NOT NULL)
      AND cardinality("acceptedChoices") = 0
      AND ("minValue" IS NULL OR "maxValue" IS NULL OR "minValue" <= "maxValue")
    )
    OR
    (
      "minValue" IS NULL AND "maxValue" IS NULL AND cardinality("acceptedChoices") > 0
    )
  );
