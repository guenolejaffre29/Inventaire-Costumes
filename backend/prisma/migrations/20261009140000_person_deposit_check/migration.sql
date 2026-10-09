-- Chèque de caution par personne. Purement additif : les fiches existantes passent à « non fourni ».
ALTER TABLE "people" ADD COLUMN "deposit_check" BOOLEAN NOT NULL DEFAULT false;
