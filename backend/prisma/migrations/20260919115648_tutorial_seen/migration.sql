-- Suit si une personne a déjà vu le guide de démarrage (null = jamais vu).
ALTER TABLE "users" ADD COLUMN "tutorial_seen_at" TIMESTAMP(3);
