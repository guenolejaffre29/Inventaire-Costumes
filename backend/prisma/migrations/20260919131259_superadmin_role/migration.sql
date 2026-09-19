-- Ajout du rôle « superadmin ».
--
-- On recrée le type au lieu d'utiliser `ALTER TYPE ... ADD VALUE` : PostgreSQL interdit
-- d'employer une valeur d'enum fraîchement ajoutée dans la même transaction, or la promotion
-- du compte fondateur ci-dessous doit se faire dans cette migration.
ALTER TYPE "UserRole" RENAME TO "UserRole_old";
CREATE TYPE "UserRole" AS ENUM ('superadmin', 'admin', 'member');
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "role" TYPE "UserRole" USING ("role"::text::"UserRole");
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'member';
DROP TYPE "UserRole_old";

-- Le compte fondateur (le plus ancien administrateur) devient superadmin.
UPDATE "users"
SET "role" = 'superadmin'
WHERE "id" = (
  SELECT "id" FROM "users" WHERE "role" = 'admin' ORDER BY "created_at" ASC LIMIT 1
);

-- Un seul superadmin, garanti par la base et pas seulement par le code applicatif.
CREATE UNIQUE INDEX "users_single_superadmin" ON "users" (("role")) WHERE "role" = 'superadmin';
