-- AlterTable
ALTER TABLE "clothing_items" DROP COLUMN "borrowed_at",
DROP COLUMN "borrowed_by",
DROP COLUMN "status";

-- DropEnum
DROP TYPE "ClothingStatus";
