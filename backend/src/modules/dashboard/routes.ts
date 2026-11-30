import type { FastifyInstance } from "fastify";

export default async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  // Statistiques de l'inventaire commun : identiques pour tout compte connecté.
  app.get("/statistics", async (request, reply) => {
    const prisma = app.prisma;

    const [distinctItemsCount, quantitySum, categoriesCount, repairCondition, itemsByCategory, itemsByCondition] =
      await Promise.all([
        prisma.clothingItem.count(),
        prisma.clothingItem.aggregate({ _sum: { quantity: true } }),
        prisma.category.count(),
        prisma.condition.findFirst({ where: { name: "À réparer" } }),
        prisma.clothingItem.groupBy({ by: ["categoryId"], _count: { _all: true } }),
        prisma.clothingItem.groupBy({ by: ["conditionId"], _count: { _all: true } }),
      ]);

    // Les prêts sont l'activité principale : combien de pièces dehors, chez combien de personnes,
    // et combien de ces personnes n'ont pas encore donné de chèque de caution.
    const [piecesOnLoan, borrowers] = await Promise.all([
      prisma.loan.count({ where: { returnedAt: null } }),
      prisma.person.findMany({
        where: { loans: { some: { returnedAt: null } } },
        select: { depositCheck: true },
      }),
    ]);

    const itemsToRepairCount = repairCondition
      ? await prisma.clothingItem.count({ where: { conditionId: repairCondition.id } })
      : 0;

    const [categories, conditions] = await Promise.all([
      prisma.category.findMany({ select: { id: true, name: true } }),
      prisma.condition.findMany({ select: { id: true, name: true } }),
    ]);
    const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
    const conditionNames = new Map(conditions.map((c) => [c.id, c.name]));

    reply.send({
      totalItems: distinctItemsCount,
      totalQuantity: quantitySum._sum.quantity ?? 0,
      totalCategories: categoriesCount,
      itemsToRepair: itemsToRepairCount,
      piecesOnLoan,
      borrowersCount: borrowers.length,
      borrowersWithoutDeposit: borrowers.filter((b) => !b.depositCheck).length,
      distributionByCategory: itemsByCategory.map((row) => ({
        label: row.categoryId ? (categoryNames.get(row.categoryId) ?? "Autre") : "Sans catégorie",
        count: row._count._all,
      })),
      distributionByCondition: itemsByCondition.map((row) => ({
        label: row.conditionId ? (conditionNames.get(row.conditionId) ?? "Autre") : "Sans état",
        count: row._count._all,
      })),
    });
  });

  app.get("/history", async (request, reply) => {
    const prisma = app.prisma;
    const months = 12;

    const [items, movements] = await Promise.all([
      prisma.clothingItem.findMany({ select: { createdAt: true } }),
      prisma.inventoryMovement.findMany({ select: { createdAt: true, delta: true } }),
    ]);

    // Construit les N derniers mois (du plus ancien au plus récent), même sans données,
    // pour que le graphique affiche une échelle de temps continue.
    const now = new Date();
    const monthKeys: string[] = [];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
    const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

    const itemsAddedByMonth = new Map<string, number>();
    for (const item of items) {
      const key = monthKey(new Date(item.createdAt));
      itemsAddedByMonth.set(key, (itemsAddedByMonth.get(key) ?? 0) + 1);
    }

    const quantityDeltaByMonth = new Map<string, number>();
    for (const movement of movements) {
      const key = monthKey(new Date(movement.createdAt));
      quantityDeltaByMonth.set(key, (quantityDeltaByMonth.get(key) ?? 0) + movement.delta);
    }

    // Quantité cumulée avant le début de la fenêtre affichée, pour démarrer le graphique
    // au bon niveau plutôt qu'à zéro.
    const windowStart = monthKeys[0]!;
    let cumulativeQuantity = movements
      .filter((m) => monthKey(new Date(m.createdAt)) < windowStart)
      .reduce((sum, m) => sum + m.delta, 0);

    const history = monthKeys.map((key) => {
      cumulativeQuantity += quantityDeltaByMonth.get(key) ?? 0;
      return {
        month: key,
        itemsAdded: itemsAddedByMonth.get(key) ?? 0,
        totalQuantity: cumulativeQuantity,
      };
    });

    reply.send({ history });
  });
}
