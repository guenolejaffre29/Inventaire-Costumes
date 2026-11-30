/**
 * Restaure une sauvegarde JSON produite par scripts/backup.ts.
 *
 * Usage : npx tsx scripts/restore.ts chemin-vers-backup.json [--force]
 *
 * Par sécurité, refuse de s'exécuter si la base cible contient déjà des utilisateurs, sauf avec
 * --force (auquel cas les données existantes sont entièrement remplacées par la sauvegarde).
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface Backup {
  version: number;
  exportedAt: string;
  tables: {
    users: Prisma.UserCreateManyInput[];
    categories: Prisma.CategoryCreateManyInput[];
    locations: Prisma.LocationCreateManyInput[];
    /** Présent seulement dans les sauvegardes ≤ v2 : les marques ont été retirées du modèle. */
    brands?: unknown[];
    conditions: Prisma.ConditionCreateManyInput[];
    /** Référentiel des emprunteurs, apparu en v3. */
    people?: Prisma.PersonCreateManyInput[];
    clothingItems: Prisma.ClothingItemCreateManyInput[];
    inventoryMovements: Prisma.InventoryMovementCreateManyInput[];
    loans?: Prisma.LoanCreateManyInput[];
    activityLog: Prisma.ActivityLogCreateManyInput[];
  };
}

async function main() {
  const filePath = process.argv[2];
  const force = process.argv.includes("--force");
  if (!filePath) {
    console.error("Usage: npx tsx scripts/restore.ts chemin-vers-backup.json [--force]");
    process.exit(1);
  }

  const backup: Backup = JSON.parse(readFileSync(filePath, "utf-8"));
  // backup.ts sérialise les id BigInt (inventory_movements, activity_log) en chaînes pour le
  // JSON : on les reconvertit ici, car le client Prisma attend un vrai bigint, pas une chaîne.
  backup.tables.inventoryMovements = backup.tables.inventoryMovements.map((m) => ({ ...m, id: BigInt(m.id as never) }));
  backup.tables.activityLog = backup.tables.activityLog.map((a) => ({ ...a, id: BigInt(a.id as never) }));

  // Sauvegardes antérieures à la table loans (version 1) : les articles emprunté portaient
  // encore status/borrowed_by/borrowed_at directement, colonnes supprimées depuis (remplacées
  // par des prêts individuels par pièce). On retire ces champs devenus inconnus du client
  // Prisma, et on reconstitue un prêt ouvert pour chaque article qui était marqué emprunté,
  // pour ne pas perdre cette information à la restauration.
  // Les emprunteurs étaient désignés par un simple nom libre ; ils ont depuis une fiche
  // Person. On recrée donc une fiche (groupe « autres ») pour chaque nom rencontré, en
  // dédoublonnant sur le nom normalisé comme le fait l'API.
  const people = new Map<string, Prisma.PersonCreateManyInput>();
  for (const person of backup.tables.people ?? []) {
    people.set((person.name as string).trim().toLowerCase(), person);
  }
  function personIdForName(name: string, userId: string): string {
    const key = name.trim().toLowerCase();
    const existing = people.get(key);
    if (existing) return existing.id as string;
    const created: Prisma.PersonCreateManyInput = { id: randomUUID(), userId, name: name.trim(), group: "autres" };
    people.set(key, created);
    return created.id as string;
  }

  const hadLoansTable = Array.isArray(backup.tables.loans);
  const legacyLoans: Prisma.LoanCreateManyInput[] = [];
  backup.tables.clothingItems = backup.tables.clothingItems.map((item) => {
    const raw = item as unknown as Record<string, unknown>;
    // brandId a disparu du modèle en même temps que les marques ; size et color ensuite.
    const { status, borrowedBy, borrowedAt, brandId, size, color, ...rest } = raw;
    if (!hadLoansTable && status === "lent") {
      legacyLoans.push({
        clothingItemId: rest.id as string,
        userId: rest.userId as string,
        personId: personIdForName(
          (borrowedBy as string | null) ?? "Emprunteur inconnu (sauvegarde antérieure)",
          rest.userId as string,
        ),
        lentAt: borrowedAt ? new Date(borrowedAt as string) : new Date(backup.exportedAt),
      });
    }
    return rest as Prisma.ClothingItemCreateManyInput;
  });
  backup.tables.loans ??= [];
  // Sauvegardes v2 : les prêts portaient borrowerName au lieu d'un personId.
  backup.tables.loans = backup.tables.loans.map((loan) => {
    const raw = loan as unknown as Record<string, unknown>;
    const { borrowerName, ...rest } = raw;
    if (!rest.personId && typeof borrowerName === "string") {
      rest.personId = personIdForName(borrowerName, rest.userId as string);
    }
    return rest as Prisma.LoanCreateManyInput;
  });
  backup.tables.loans.push(...legacyLoans);
  backup.tables.people = [...people.values()];

  const existingUsers = await prisma.user.count();
  if (existingUsers > 0 && !force) {
    console.error(
      `La base contient déjà ${existingUsers} utilisateur(s). Relancez avec --force pour tout remplacer par la sauvegarde (destructif).`,
    );
    process.exit(1);
  }

  await prisma.$transaction(
    async (tx) => {
      if (force) {
        // Ordre inverse des dépendances (FK) pour tout vider proprement.
        await tx.activityLog.deleteMany();
        await tx.loan.deleteMany();
        await tx.person.deleteMany();
        await tx.inventoryMovement.deleteMany();
        await tx.clothingItem.deleteMany();
        await tx.condition.deleteMany();
        await tx.location.deleteMany();
        await tx.category.deleteMany();
        await tx.connectionCode.deleteMany();
        await tx.session.deleteMany();
        await tx.user.deleteMany();
      }

      await tx.user.createMany({ data: backup.tables.users });

      // Catégories/emplacements sont auto-référencés (parentId) : on les insère d'abord sans
      // parent, puis on renseigne le parent dans un second passage pour respecter les FK.
      await tx.category.createMany({
        data: backup.tables.categories.map((c) => ({ ...c, parentId: null })),
      });
      for (const c of backup.tables.categories) {
        if (c.parentId) {
          await tx.category.update({ where: { id: c.id as string }, data: { parentId: c.parentId as string } });
        }
      }

      await tx.location.createMany({
        data: backup.tables.locations.map((l) => ({ ...l, parentId: null })),
      });
      for (const l of backup.tables.locations) {
        if (l.parentId) {
          await tx.location.update({ where: { id: l.id as string }, data: { parentId: l.parentId as string } });
        }
      }

      await tx.condition.createMany({ data: backup.tables.conditions });
      await tx.person.createMany({ data: backup.tables.people! });
      await tx.clothingItem.createMany({ data: backup.tables.clothingItems });
      await tx.inventoryMovement.createMany({ data: backup.tables.inventoryMovements });
      await tx.loan.createMany({ data: backup.tables.loans! });
      await tx.activityLog.createMany({ data: backup.tables.activityLog });
    },
    { timeout: 60_000 },
  );

  const totalRows = Object.values(backup.tables).reduce((sum, rows) => sum + rows.length, 0);
  console.log(`Restauration terminée (${totalRows} lignes) depuis ${filePath}.`);
  console.log("Les sessions actives ont été effacées : chaque utilisateur devra se reconnecter.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
