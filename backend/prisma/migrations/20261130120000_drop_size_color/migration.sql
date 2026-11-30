-- Taille et couleur ne sont plus suivies pour les pièces d'inventaire.
ALTER TABLE "clothing_items" DROP COLUMN "size",
DROP COLUMN "color";
