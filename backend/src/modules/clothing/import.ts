import type { PrismaClient } from "@prisma/client";
import { logActivity } from "../../lib/activity-log.js";
import { parseCsv } from "../../lib/csv.js";
import { buildReference } from "../../lib/reference.js";

const EXPECTED_HEADERS = [
  "reference",
  "nom",
  "categorie",
  "taille",
  "couleur",
  "etat",
  "emplacement",
  "quantite",
  "valeur_estimee",
  "description",
] as const;

export interface ImportSummary {
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

/** Résout un nom de catégorie/état/emplacement vers un id, en le créant s'il n'existe pas
 * encore (import censé rester simple : pas besoin de tout pré-créer avant). */
class NameResolver {
  private cache = new Map<string, string>();

  constructor(
    private readonly find: (name: string) => Promise<{ id: string; name: string } | null>,
    private readonly create: (name: string) => Promise<{ id: string }>,
  ) {}

  async resolve(rawName: string): Promise<string | undefined> {
    const name = rawName.trim();
    if (!name) return undefined;
    const key = name.toLowerCase();
    const cached = this.cache.get(key);
    if (cached) return cached;

    const existing = await this.find(name);
    if (existing) {
      this.cache.set(key, existing.id);
      return existing.id;
    }
    const created = await this.create(name);
    this.cache.set(key, created.id);
    return created.id;
  }
}

export async function importClothesFromCsv(
  prisma: PrismaClient,
  userId: string,
  csvText: string,
): Promise<ImportSummary> {
  const rows = parseCsv(csvText);
  const summary: ImportSummary = { created: 0, updated: 0, errors: [] };
  if (rows.length === 0) {
    summary.errors.push({ row: 0, message: "Fichier CSV vide." });
    return summary;
  }

  const header = rows[0]!.map((h) => h.trim().toLowerCase());
  const columnIndex = new Map(header.map((h, i) => [h, i]));
  if (!columnIndex.has("nom") || !columnIndex.has("quantite")) {
    summary.errors.push({
      row: 1,
      message: `En-têtes attendues manquantes. Colonnes reconnues : ${EXPECTED_HEADERS.join(", ")}.`,
    });
    return summary;
  }

  const categories = new NameResolver(
    (name) => prisma.category.findFirst({ where: { name: { equals: name, mode: "insensitive" } } }),
    (name) => prisma.category.create({ data: { userId, name } }),
  );
  const conditions = new NameResolver(
    (name) => prisma.condition.findFirst({ where: { name: { equals: name, mode: "insensitive" } } }),
    (name) => prisma.condition.create({ data: { userId, name } }),
  );
  const locations = new NameResolver(
    (name) => prisma.location.findFirst({ where: { name: { equals: name, mode: "insensitive" } } }),
    (name) => prisma.location.create({ data: { userId, name } }),
  );

  const existingItems = await prisma.clothingItem.findMany({
    select: { id: true, reference: true, quantity: true, _count: { select: { loans: { where: { returnedAt: null } } } } },
  });
  const itemsByReference = new Map(existingItems.map((i) => [i.reference, i]));
  const usedReferences = new Set(existingItems.map((i) => i.reference));

  const get = (row: string[], key: (typeof EXPECTED_HEADERS)[number]): string => {
    const idx = columnIndex.get(key);
    return idx !== undefined ? (row[idx] ?? "").trim() : "";
  };

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]!;
    const rowNumber = r + 1; // +1 pour compter la ligne d'en-tête comme ligne 1
    try {
      const name = get(row, "nom");
      if (!name) {
        summary.errors.push({ row: rowNumber, message: "Nom manquant, ligne ignorée." });
        continue;
      }

      const quantityText = get(row, "quantite");
      const quantity = quantityText === "" ? 0 : Number.parseInt(quantityText, 10);
      if (Number.isNaN(quantity) || quantity < 0) {
        summary.errors.push({ row: rowNumber, message: `Quantité invalide : "${quantityText}".` });
        continue;
      }

      const [categoryId, conditionId, locationId] = await Promise.all([
        categories.resolve(get(row, "categorie")),
        conditions.resolve(get(row, "etat")),
        locations.resolve(get(row, "emplacement")),
      ]);

      const estimatedValueText = get(row, "valeur_estimee");
      const estimatedValue = estimatedValueText ? Number.parseFloat(estimatedValueText.replace(",", ".")) : null;
      const description = get(row, "description") || null;
      const size = get(row, "taille") || null;
      const color = get(row, "couleur") || null;

      const reference = get(row, "reference");
      const existing = reference ? itemsByReference.get(reference) : undefined;

      if (existing) {
        const activeLoanCount = existing._count.loans;
        if (quantity < activeLoanCount) {
          summary.errors.push({
            row: rowNumber,
            message: `Quantité ${quantity} inférieure au nombre de pièces actuellement empruntées (${activeLoanCount}), ligne ignorée.`,
          });
          continue;
        }
        const delta = quantity - existing.quantity;
        await prisma.clothingItem.update({
          where: { id: existing.id },
          data: { name, categoryId, conditionId, locationId, size, color, quantity, estimatedValue, description },
        });
        if (delta !== 0) {
          await prisma.inventoryMovement.create({
            data: { clothingItemId: existing.id, userId, delta, reason: "Import CSV (mise à jour)" },
          });
        }
        summary.updated += 1;
      } else {
        const finalReference = reference
          ? usedReferences.has(reference)
            ? buildReference(name, usedReferences)
            : reference
          : buildReference(name, usedReferences);
        usedReferences.add(finalReference);

        const created = await prisma.clothingItem.create({
          data: {
            userId,
            reference: finalReference,
            name,
            categoryId,
            conditionId,
            locationId,
            size,
            color,
            quantity,
            estimatedValue,
            description,
          },
        });
        if (quantity > 0) {
          await prisma.inventoryMovement.create({
            data: { clothingItemId: created.id, userId, delta: quantity, reason: "Import CSV" },
          });
        }
        summary.created += 1;
      }
    } catch (error) {
      summary.errors.push({
        row: rowNumber,
        message: error instanceof Error ? error.message : "Erreur inconnue.",
      });
    }
  }

  await logActivity(prisma, {
    userId,
    entityType: "clothing_item",
    entityId: userId,
    action: "create",
    summary: `Import CSV : ${summary.created} créé(s), ${summary.updated} mis à jour, ${summary.errors.length} erreur(s)`,
  });

  return summary;
}
