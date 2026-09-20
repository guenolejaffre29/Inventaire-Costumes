import type { FastifyInstance } from "fastify";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { createLocationSchema, reorderLocationsSchema, updateLocationSchema } from "./schemas.js";

async function assertNoCycle(
  app: FastifyInstance,
  locationId: string,
  proposedParentId: string,
): Promise<void> {
  if (locationId === proposedParentId) {
    throw new ValidationError("Un emplacement ne peut pas être son propre sous-emplacement.");
  }
  let current: string | null = proposedParentId;
  while (current) {
    const parent: { id: string; parentId: string | null } | null = await app.prisma.location.findFirst({
      where: { id: current },
      select: { id: true, parentId: true },
    });
    if (!parent) break;
    if (parent.id === locationId) {
      throw new ValidationError("Ce déplacement créerait une boucle dans l'arborescence des emplacements.");
    }
    current = parent.parentId;
  }
}

export default async function locationsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get("/", async (request, reply) => {
    const locations = await app.prisma.location.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    reply.send({ locations });
  });

  app.post("/", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const input = createLocationSchema.parse(request.body);
    if (input.parentId) {
      const parent = await app.prisma.location.findFirst({
        where: { id: input.parentId },
      });
      if (!parent) throw new NotFoundError("Emplacement parent");
    }
    const maxPosition = await app.prisma.location.aggregate({
      where: { parentId: input.parentId ?? null },
      _max: { position: true },
    });
    const location = await app.prisma.location.create({
      data: {
        userId: request.user!.id,
        name: input.name,
        parentId: input.parentId ?? null,
        position: (maxPosition._max.position ?? -1) + 1,
      },
    });
    reply.status(201).send({ location });
  });

  app.patch("/:id", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = updateLocationSchema.parse(request.body);

    const existing = await app.prisma.location.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Emplacement");

    if (input.parentId) {
      await assertNoCycle(app, id, input.parentId);
    }

    const location = await app.prisma.location.update({
      where: { id },
      data: { name: input.name, parentId: input.parentId },
    });
    reply.send({ location });
  });

  app.delete("/:id", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await app.prisma.location.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Emplacement");

    await app.prisma.location.delete({ where: { id } });
    reply.status(204).send();
  });

  app.post("/reorder", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { orderedIds } = reorderLocationsSchema.parse(request.body);
    await app.prisma.$transaction(
      orderedIds.map((id, index) =>
        app.prisma.location.updateMany({
          where: { id },
          data: { position: index },
        }),
      ),
    );
    reply.send({ ok: true });
  });
}
