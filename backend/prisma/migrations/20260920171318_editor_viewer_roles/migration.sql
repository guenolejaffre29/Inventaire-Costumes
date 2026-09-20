-- Ajout des rôles editor (modificateur) et viewer (lecteur).
-- Purement additif : aucune ligne existante ne référence ces valeurs, pas de risque de
-- transaction bloquée par l'ajout d'une valeur d'enum utilisée dans la même migration.
ALTER TYPE "UserRole" ADD VALUE 'editor';
ALTER TYPE "UserRole" ADD VALUE 'viewer';
