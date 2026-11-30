-- Catégories génériques de démonstration (T-shirts, Jeans…) restées dans l'inventaire réel.
-- On ne retire que celles de premier niveau qui sont VIDES : aucun costume, aucune
-- sous-catégorie. Une catégorie de ce nom réellement utilisée est conservée telle quelle.
DELETE FROM "categories" c
WHERE c."parent_id" IS NULL
  AND c."name" IN ('T-shirts', 'Chemises', 'Pulls', 'Sweats', 'Vestes', 'Manteaux', 'Pantalons',
                   'Jeans', 'Shorts', 'Sous-vêtements', 'Chaussures', 'Accessoires', 'Autres')
  AND NOT EXISTS (SELECT 1 FROM "clothing_items" ci WHERE ci."category_id" = c."id")
  AND NOT EXISTS (SELECT 1 FROM "categories" k WHERE k."parent_id" = c."id");
