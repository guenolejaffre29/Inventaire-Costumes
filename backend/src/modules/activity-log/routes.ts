import type { FastifyInstance } from "fastify";
import { z } from "zod";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export default async function activityLogRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  // Journal commun : chaque entrée nomme déjà son auteur dans son résumé.
  app.get("/", async (request, reply) => {
    const { page, pageSize } = querySchema.parse(request.query);

    const [entries, total] = await Promise.all([
      app.prisma.activityLog.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      app.prisma.activityLog.count(),
    ]);

    reply.send({
      entries: entries.map((entry) => ({ ...entry, id: entry.id.toString() })),
      total,
      page,
      pageSize,
    });
  });
}
