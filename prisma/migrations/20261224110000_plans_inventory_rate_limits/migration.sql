-- DropIndex
DROP INDEX "routine_item_routineId_category_key";

-- AlterTable
ALTER TABLE "product" ADD COLUMN     "customBrandName" TEXT;

-- AlterTable
ALTER TABLE "routine" ADD COLUMN     "result" JSONB;

-- CreateTable
CREATE TABLE "rate_limit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL,

    CONSTRAINT "rate_limit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rate_limit_key_key" ON "rate_limit"("key");

-- CreateIndex
CREATE UNIQUE INDEX "routine_item_routineId_category_status_key" ON "routine_item"("routineId", "category", "status");

