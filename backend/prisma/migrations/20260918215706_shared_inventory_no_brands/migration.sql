-- Inventaire partagé entre tous les comptes : les contraintes d'unicité ne dépendent plus
-- du compte créateur (user_id reste, mais ne signifie plus que « créé par »).
-- Supprime aussi la caractéristique « marque » des costumes.

-- DropForeignKey
ALTER TABLE "brands" DROP CONSTRAINT "brands_user_id_fkey";

-- DropForeignKey
ALTER TABLE "clothing_items" DROP CONSTRAINT "clothing_items_brand_id_fkey";

-- DropIndex
DROP INDEX "categories_user_id_parent_id_name_key";

-- DropIndex
DROP INDEX "clothing_items_user_id_reference_key";

-- DropIndex
DROP INDEX "conditions_user_id_name_key";

-- DropIndex
DROP INDEX "locations_user_id_parent_id_name_key";

-- DropIndex
DROP INDEX "people_user_id_name_key";

-- AlterTable
ALTER TABLE "clothing_items" DROP COLUMN "brand_id";

-- DropTable
DROP TABLE "brands";

-- CreateIndex
CREATE UNIQUE INDEX "categories_parent_id_name_key" ON "categories"("parent_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "clothing_items_reference_key" ON "clothing_items"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "conditions_name_key" ON "conditions"("name");

-- CreateIndex
CREATE UNIQUE INDEX "locations_parent_id_name_key" ON "locations"("parent_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "people_name_key" ON "people"("name");

