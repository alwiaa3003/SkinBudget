-- DropForeignKey
ALTER TABLE "recommendation" DROP CONSTRAINT "recommendation_productId_fkey";

-- DropForeignKey
ALTER TABLE "routine_item" DROP CONSTRAINT "routine_item_productId_fkey";

-- AddForeignKey
ALTER TABLE "routine_item" ADD CONSTRAINT "routine_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendation" ADD CONSTRAINT "recommendation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
