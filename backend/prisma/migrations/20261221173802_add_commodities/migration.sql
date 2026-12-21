-- CreateEnum
CREATE TYPE "AttributeType" AS ENUM ('NUMBER', 'CHOICE');

-- CreateTable
CREATE TABLE "units" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "nameHi" TEXT,
    "symbol" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commodities" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameHi" TEXT,
    "unitId" UUID NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commodities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commodity_attributes" (
    "id" UUID NOT NULL,
    "commodityId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameHi" TEXT,
    "type" "AttributeType" NOT NULL,
    "unitLabel" TEXT,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "min" DECIMAL(14,4),
    "max" DECIMAL(14,4),
    "options" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commodity_attributes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "units_name_key" ON "units"("name");

-- CreateIndex
CREATE UNIQUE INDEX "units_symbol_key" ON "units"("symbol");

-- CreateIndex
CREATE UNIQUE INDEX "commodities_code_key" ON "commodities"("code");

-- CreateIndex
CREATE UNIQUE INDEX "commodities_name_key" ON "commodities"("name");

-- CreateIndex
CREATE INDEX "commodities_unitId_idx" ON "commodities"("unitId");

-- CreateIndex
CREATE INDEX "commodity_attributes_commodityId_idx" ON "commodity_attributes"("commodityId");

-- CreateIndex
CREATE UNIQUE INDEX "commodity_attributes_commodityId_key_key" ON "commodity_attributes"("commodityId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "commodity_attributes_commodityId_name_key" ON "commodity_attributes"("commodityId", "name");

-- AddForeignKey
ALTER TABLE "commodities" ADD CONSTRAINT "commodities_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commodity_attributes" ADD CONSTRAINT "commodity_attributes_commodityId_fkey" FOREIGN KEY ("commodityId") REFERENCES "commodities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
