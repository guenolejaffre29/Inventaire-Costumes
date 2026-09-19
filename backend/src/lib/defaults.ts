import type { Prisma, PrismaClient } from "@prisma/client";

export const DEFAULT_CATEGORIES = [
  "T-shirts",
  "Chemises",
  "Pulls",
  "Sweats",
  "Vestes",
  "Manteaux",
  "Pantalons",
  "Jeans",
  "Shorts",
  "Sous-vêtements",
  "Chaussures",
  "Accessoires",
  "Autres",
];

export const DEFAULT_CONDITIONS = [
  "Neuf",
  "Comme neuf",
  "Très bon état",
  "Bon état",
  "Usé",
  "À réparer",
  "À donner",
  "À vendre",
  "Hors service",
];

/** Crée les catégories et états par défaut, uniquement si l'inventaire est encore vierge.
 * L'inventaire étant commun à l'association, un nouveau compte rejoint l'existant : il ne
 * doit surtout pas redupliquer les catégories. */
/** Accepte un client de transaction aussi bien que le client global (premier lancement). */
export async function seedDefaultsForUser(
  prisma: PrismaClient | Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  if ((await prisma.category.count()) === 0) {
    await prisma.category.createMany({
      data: DEFAULT_CATEGORIES.map((name, index) => ({ userId, name, position: index })),
    });
  }
  if ((await prisma.condition.count()) === 0) {
    await prisma.condition.createMany({
      data: DEFAULT_CONDITIONS.map((name, index) => ({ userId, name, position: index, isDefault: true })),
    });
  }
}
