-- L'ancien rôle « Modificateur » restreint (editor) disparaît : ses comptes passent au rôle
-- member, désormais affiché « Modificateur » (droits complets sur l'inventaire, y compris
-- catégories/emplacements/états). La valeur 'editor' reste dans l'enum, inutilisée.
UPDATE "users" SET "role" = 'member' WHERE "role" = 'editor';
