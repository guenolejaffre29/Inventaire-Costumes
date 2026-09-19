/**
 * Exporte l'inventaire courant vers le fichier de données livré avec l'application
 * (`prisma/seed-data/inventaire-initial.json`), proposé au premier lancement d'un déploiement.
 *
 * Volontairement limité à l'inventaire : ni comptes, ni sessions, ni codes de connexion, ni
 * journal d'activité. Un nouveau déploiement crée son propre compte fondateur, et aucune
 * empreinte de mot de passe ne se retrouve dans le dépôt Git.
 *
 * Usage : npx tsx scripts/export-seed-data.ts [chemin.json]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

/** L'auteur des lignes est propre à l'installation d'origine : il est réattribué à l'import. */
function withoutAuthor<T extends { userId: string | null }>(rows: T[]): Omit<T, "userId">[] {
  return rows.map(({ userId: _userId, ...rest }) => rest);
}

async function main() {
  const outPath = process.argv[2] ?? join(__dirname, "..", "prisma", "seed-data", "inventaire-initial.json");

  const [categories, locations, conditions, people, clothingItems, inventoryMovements, loans] = await Promise.all([
    prisma.category.findMany({ orderBy: { position: "asc" } }),
    prisma.location.findMany({ orderBy: { position: "asc" } }),
    prisma.condition.findMany({ orderBy: { position: "asc" } }),
    prisma.person.findMany({ orderBy: { name: "asc" } }),
    prisma.clothingItem.findMany({ orderBy: { reference: "asc" } }),
    prisma.inventoryMovement.findMany(),
    prisma.loan.findMany(),
  ]);

  const data = {
    version: 1,
    exportedAt: new Date().toISOString(),
    label: "Inventaire Kevrenn",
    summary: {
      clothingItems: clothingItems.length,
      totalQuantity: clothingItems.reduce((n, i) => n + i.quantity, 0),
      categories: categories.length,
      locations: locations.length,
      people: people.length,
      openLoans: loans.filter((l) => l.returnedAt === null).length,
    },
    tables: {
      categories: withoutAuthor(categories),
      locations: withoutAuthor(locations),
      conditions: withoutAuthor(conditions),
      people: withoutAuthor(people),
      clothingItems: withoutAuthor(clothingItems),
      // Les identifiants de mouvements sont des BigInt : régénérés à l'import, on ne les exporte pas.
      inventoryMovements: withoutAuthor(inventoryMovements).map(({ id: _id, ...rest }) => rest),
      loans: withoutAuthor(loans),
    },
  };

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(data, null, 2), "utf-8");
  console.log(`Données écrites dans ${outPath}`);
  console.log(data.summary);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
