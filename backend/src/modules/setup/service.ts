import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Prisma, PrismaClient } from "@prisma/client";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Chemin du fichier livré avec l'application, en développement comme dans l'image Docker. */
const SEED_PATH = join(__dirname, "..", "..", "..", "prisma", "seed-data", "inventaire-initial.json");

export interface SeedData {
  version: number;
  exportedAt: string;
  label: string;
  summary: {
    clothingItems: number;
    totalQuantity: number;
    categories: number;
    locations: number;
    people: number;
    openLoans: number;
  };
  tables: {
    categories: Prisma.CategoryCreateManyInput[];
    locations: Prisma.LocationCreateManyInput[];
    conditions: Prisma.ConditionCreateManyInput[];
    people: Prisma.PersonCreateManyInput[];
    clothingItems: Prisma.ClothingItemCreateManyInput[];
    inventoryMovements: Prisma.InventoryMovementCreateManyInput[];
    loans: Prisma.LoanCreateManyInput[];
  };
}

let cached: SeedData | null | undefined;

/** `null` si l'application est livrée sans inventaire de départ (cas d'un nouveau client). */
export function readSeedData(): SeedData | null {
  if (cached !== undefined) return cached;
  cached = existsSync(SEED_PATH) ? (JSON.parse(readFileSync(SEED_PATH, "utf-8")) as SeedData) : null;
  return cached;
}

/**
 * Charge l'inventaire livré dans une base vierge, en attribuant chaque ligne au compte
 * fondateur qui vient d'être créé. Les catégories et emplacements sont insérés sans parent
 * puis rattachés, pour respecter les clés étrangères de leur arborescence.
 */
export async function importSeedData(tx: Prisma.TransactionClient, data: SeedData, userId: string): Promise<void> {
  const own = <T>(rows: T[]) => rows.map((row) => ({ ...row, userId }));

  await tx.category.createMany({ data: own(data.tables.categories).map((c) => ({ ...c, parentId: null })) });
  for (const c of data.tables.categories) {
    if (c.parentId) await tx.category.update({ where: { id: c.id as string }, data: { parentId: c.parentId } });
  }

  await tx.location.createMany({ data: own(data.tables.locations).map((l) => ({ ...l, parentId: null })) });
  for (const l of data.tables.locations) {
    if (l.parentId) await tx.location.update({ where: { id: l.id as string }, data: { parentId: l.parentId } });
  }

  await tx.condition.createMany({ data: own(data.tables.conditions) });
  await tx.person.createMany({ data: own(data.tables.people) });
  await tx.clothingItem.createMany({ data: own(data.tables.clothingItems) });
  await tx.inventoryMovement.createMany({ data: own(data.tables.inventoryMovements) });
  await tx.loan.createMany({ data: own(data.tables.loans) });
}

/** Une installation est « vierge » tant qu'aucun compte n'existe : c'est ce qui autorise le setup. */
export function countUsers(prisma: PrismaClient): Promise<number> {
  return prisma.user.count();
}
