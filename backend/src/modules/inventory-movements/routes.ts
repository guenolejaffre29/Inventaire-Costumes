import type { FastifyInstance } from "fastify";
import { z } from "zod";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

/** Vue d'ensemble des mouvements de stock, tous articles confondus.
 * L'inventaire est commun à l'association : tout compte connecté voit les mêmes mouvements,
 * `user_id` n'indique plus que l'auteur du mouvement. */
export default async function inventoryMovementsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get("/", async (request, reply) => {
    const { page, pageSize } = querySchema.parse(request.query);

    const [movements, total] = await Promise.all([
      app.prisma.inventoryMovement.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { clothingItem: { select: { id: true, name: true, reference: true } } },
      }),
      app.prisma.inventoryMovement.count(),
    ]);

    reply.send({
      movements: movements.map((m) => ({ ...m, id: m.id.toString() })),
      total,
      page,
      pageSize,
    });
  });
}
