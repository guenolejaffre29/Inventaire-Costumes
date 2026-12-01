import type { FastifyInstance } from "fastify";
import { logActivity } from "../../lib/activity-log.js";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { saveCountSchema } from "./schemas.js";

/**
 * Mode inventaire : on compte tout le stock pièce par pièce, sans toucher à l'inventaire
 * principal. Chaque comptage validé est enregistré dans `inventory_counts` ; seul
 * « Tout finir » (POST /finish) reporte les comptages dans `clothing_items`.
 *
 * Jointure avec les prêts : les pièces prêtées ne sont pas en rayon, on ne peut donc compter
 * que ce qui est présent. Le nouveau total = pièces comptées + prêts en cours au moment du
 * comptage (figés dans `active_loans_at_count`).
 */
export default async function inventoryCountsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  /** Tout l'inventaire, avec le nombre actuel (en direct), les prêts en cours et le comptage
   * éventuel. Pas de pagination : la recherche et les filtres se font dans la page. */
  app.get("/", async (_request, reply) => {
    const items = await app.prisma.clothingItem.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        reference: true,
        name: true,
        quantity: true,
        categoryId: true,
        locationId: true,
        conditionId: true,
        category: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
        condition: { select: { id: true, name: true } },
        loans: {
          where: { returnedAt: null },
          orderBy: { lentAt: "asc" },
          select: { id: true, lentAt: true, person: { select: { id: true, name: true } } },
        },
        inventoryCount: {
          select: {
            countedQuantity: true,
            activeLoansAtCount: true,
            updatedAt: true,
            user: { select: { displayName: true } },
          },
        },
      },
    });

    reply.send({
      items: items.map(({ loans, inventoryCount, ...item }) => ({
        ...item,
        activeLoans: loans.map((loan) => ({
          id: loan.id,
          lentAt: loan.lentAt,
          personId: loan.person.id,
          borrowerName: loan.person.name,
        })),
        count: inventoryCount
          ? {
              countedQuantity: inventoryCount.countedQuantity,
              activeLoansAtCount: inventoryCount.activeLoansAtCount,
              newQuantity: inventoryCount.countedQuantity + inventoryCount.activeLoansAtCount,
              countedAt: inventoryCount.updatedAt,
              countedBy: inventoryCount.user?.displayName ?? null,
            }
          : null,
      })),
    });
  });

  /** Valide (ou corrige) le comptage d'un article. N'affecte pas l'inventaire principal. */
  app.put("/:clothingItemId", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { clothingItemId } = request.params as { clothingItemId: string };
    const { countedQuantity } = saveCountSchema.parse(request.body);
    const userId = request.user!.id;

    const item = await app.prisma.clothingItem.findFirst({ where: { id: clothingItemId }, select: { id: true } });
    if (!item) throw new NotFoundError("Costume");

    const activeLoansAtCount = await app.prisma.loan.count({ where: { clothingItemId, returnedAt: null } });
    const count = await app.prisma.inventoryCount.upsert({
      where: { clothingItemId },
      create: { clothingItemId, countedQuantity, activeLoansAtCount, userId },
      update: { countedQuantity, activeLoansAtCount, userId },
    });

    reply.send({
      count: {
        countedQuantity: count.countedQuantity,
        activeLoansAtCount: count.activeLoansAtCount,
        newQuantity: count.countedQuantity + count.activeLoansAtCount,
        countedAt: count.updatedAt,
        countedBy: request.user!.displayName,
      },
    });
  });

  /** Annule le comptage d'un article (il redevient « à compter »). */
  app.delete("/:clothingItemId", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { clothingItemId } = request.params as { clothingItemId: string };
    await app.prisma.inventoryCount.deleteMany({ where: { clothingItemId } });
    reply.status(204).send();
  });

  /** Abandonne toute la session : efface les comptages sans rien appliquer. */
  app.delete("/", { preHandler: app.requireInventoryWrite }, async (_request, reply) => {
    await app.prisma.inventoryCount.deleteMany({});
    reply.status(204).send();
  });

  /** « Tout finir » : applique chaque comptage à l'inventaire principal (avec un mouvement de
   * stock pour chaque écart, visible dans l'historique), puis clôt la session. */
  app.post("/finish", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const userId = request.user!.id;

    const result = await app.prisma.$transaction(async (tx) => {
      const counts = await tx.inventoryCount.findMany({
        include: {
          clothingItem: {
            select: { id: true, name: true, quantity: true, _count: { select: { loans: { where: { returnedAt: null } } } } },
          },
        },
      });
      if (counts.length === 0) throw new ValidationError("Aucun comptage à appliquer.");

      let changed = 0;
      for (const count of counts) {
        const item = count.clothingItem;
        // Garde-fou : le total ne descend jamais sous le nombre de pièces actuellement
        // prêtées (même règle que l'ajustement manuel).
        const newQuantity = Math.max(count.countedQuantity + count.activeLoansAtCount, item._count.loans);
        const delta = newQuantity - item.quantity;
        if (delta === 0) continue;
        changed += 1;
        await tx.inventoryMovement.create({
          data: { clothingItemId: item.id, userId, delta, reason: "Inventaire (mode inventaire)" },
        });
        await tx.clothingItem.update({ where: { id: item.id }, data: { quantity: newQuantity } });
      }

      await tx.inventoryCount.deleteMany({});
      return { applied: counts.length, changed };
    });

    await logActivity(app.prisma, {
      userId,
      entityType: "inventory",
      entityId: "inventory-count",
      action: "update",
      summary: `${request.user!.displayName} a terminé un inventaire : ${result.applied} article(s) compté(s), ${result.changed} quantité(s) corrigée(s)`,
    });

    reply.send(result);
  });
}
