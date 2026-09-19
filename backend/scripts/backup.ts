/**
 * Sauvegarde logique de toutes les données métier (hors sessions/tentatives de connexion,
 * qui sont éphémères et se régénèrent seules) au format JSON. Fonctionne avec n'importe quelle
 * base PostgreSQL (locale ou de production) accessible via DATABASE_URL, sans dépendre de
 * pg_dump (non fourni par le paquet PostgreSQL embarqué utilisé pour la base locale sans Docker).
 *
 * Usage : npx tsx scripts/backup.ts [chemin-de-sortie.json]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function jsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  return value;
}

async function main() {
  const outPath = process.argv[2] ?? `backups/backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;

  const [users, categories, locations, conditions, people, clothingItems, inventoryMovements, loans, activityLog] =
    await Promise.all([
      prisma.user.findMany(),
      prisma.category.findMany(),
      prisma.location.findMany(),
      prisma.condition.findMany(),
      prisma.person.findMany(),
      prisma.clothingItem.findMany(),
      prisma.inventoryMovement.findMany(),
      prisma.loan.findMany(),
      prisma.activityLog.findMany(),
    ]);

  const backup = {
    // v3 : les marques ont disparu du modèle, les personnes (référentiel des emprunteurs) s'y ajoutent.
    version: 3,
    exportedAt: new Date().toISOString(),
    tables: {
      users,
      categories,
      locations,
      conditions,
      people,
      clothingItems,
      inventoryMovements,
      loans,
      activityLog,
    },
  };

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(backup, (_key, value) => jsonSafe(value), 2), "utf-8");
  const totalRows = Object.values(backup.tables).reduce((sum, rows) => sum + rows.length, 0);
  console.log(`Sauvegarde écrite dans ${outPath} (${totalRows} lignes au total).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
