-- CreateTable
CREATE TABLE "scans" (
    "id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "barcode" TEXT,
    "product_name" TEXT,
    "brand" TEXT,
    "category" TEXT NOT NULL,
    "risk_level" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "report_json" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flagged_barcodes" (
    "id" SERIAL NOT NULL,
    "device_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flagged_barcodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verified_products" (
    "barcode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "quantity" TEXT,
    "categories" TEXT,
    "ingredients" TEXT,
    "image_url" TEXT,
    "registry_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verified_products_pkey" PRIMARY KEY ("barcode")
);

-- CreateIndex
CREATE INDEX "idx_scans_device_created" ON "scans"("device_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_flagged_code" ON "flagged_barcodes"("code");

-- CreateIndex
CREATE UNIQUE INDEX "uq_flagged_device_code" ON "flagged_barcodes"("device_id", "code");
