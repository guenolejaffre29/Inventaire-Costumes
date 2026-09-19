-- Introduit un référentiel de personnes : les emprunts ne portent plus un nom libre mais
-- pointent vers une fiche. Les noms déjà saisis sont convertis en fiches pour ne rien perdre
-- (placés dans « autres », le groupe réel n'étant pas connu automatiquement).

-- CreateEnum
CREATE TYPE "PersonGroup" AS ENUM ('danseurs', 'sonneurs', 'autres');

-- CreateEnum
CREATE TYPE "PersonAgeGroup" AS ENUM ('enfants', 'ados', 'adultes');

-- CreateTable
CREATE TABLE "people" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "person_group" "PersonGroup" NOT NULL,
    "age_group" "PersonAgeGroup",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "people_user_id_person_group_idx" ON "people"("user_id", "person_group");

-- CreateIndex
CREATE UNIQUE INDEX "people_user_id_name_key" ON "people"("user_id", "name");

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reprise des données : une fiche par nom d'emprunteur déjà utilisé.
INSERT INTO "people" ("id", "user_id", "name", "person_group", "created_at", "updated_at")
SELECT gen_random_uuid(), "user_id", "borrower_name", 'autres', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "user_id", "borrower_name" FROM "loans") AS existants;

-- AlterTable : colonne ajoutée sans contrainte, le temps de la remplir.
ALTER TABLE "loans" ADD COLUMN "person_id" TEXT;

UPDATE "loans"
SET "person_id" = "people"."id"
FROM "people"
WHERE "people"."user_id" = "loans"."user_id"
  AND "people"."name" = "loans"."borrower_name";

ALTER TABLE "loans" ALTER COLUMN "person_id" SET NOT NULL;

-- DropIndex
DROP INDEX "loans_user_id_borrower_name_idx";

-- AlterTable
ALTER TABLE "loans" DROP COLUMN "borrower_name";

-- CreateIndex
CREATE INDEX "loans_user_id_person_id_idx" ON "loans"("user_id", "person_id");

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
