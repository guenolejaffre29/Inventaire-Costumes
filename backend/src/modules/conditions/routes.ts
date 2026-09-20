import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ConflictError, NotFoundError } from "../../lib/errors.js";

const upsertConditionSchema = z.object({ name: z.string().min(1).max(120) });
const reorderConditionsSchema = z.object({ orderedIds: z.array(z.string().uuid()).min(1) });

export default async function conditionsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get("/", async (request, reply) => {
    const conditions = await app.prisma.condition.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    reply.send({ conditions });
  });

  app.post("/", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { name } = upsertConditionSchema.parse(request.body);
    const existing = await app.prisma.condition.findFirst({ where: { name } });
    if (existing) throw new ConflictError("Cet état existe déjà.");

    const maxPosition = await app.prisma.condition.aggregate({
      where: {},
      _max: { position: true },
    });
    const condition = await app.prisma.condition.create({
      data: { userId: request.user!.id, name, position: (maxPosition._max.position ?? -1) + 1 },
    });
    reply.status(201).send({ condition });
  });

  app.patch("/:id", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { name } = upsertConditionSchema.parse(request.body);

    const existing = await app.prisma.condition.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("État");

    const condition = await app.prisma.condition.update({ where: { id }, data: { name } });
    reply.send({ condition });
  });

  app.delete("/:id", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await app.prisma.condition.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("État");

    await app.prisma.condition.delete({ where: { id } });
    reply.status(204).send();
  });

  app.post("/reorder", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { orderedIds } = reorderConditionsSchema.parse(request.body);
    await app.prisma.$transaction(
      orderedIds.map((id, index) =>
        app.prisma.condition.updateMany({
          where: { id },
          data: { position: index },
        }),
      ),
    );
    reply.send({ ok: true });
  });
}
