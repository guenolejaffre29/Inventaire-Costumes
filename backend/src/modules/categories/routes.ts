import type { FastifyInstance } from "fastify";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { createCategorySchema, reorderCategoriesSchema, updateCategorySchema } from "./schemas.js";

/** Remonte la chaîne des parents pour vérifier qu'on ne crée pas de cycle (catégorie parente d'elle-même). */
async function assertNoCycle(
  app: FastifyInstance,
  categoryId: string,
  proposedParentId: string,
): Promise<void> {
  if (categoryId === proposedParentId) {
    throw new ValidationError("Une catégorie ne peut pas être sa propre sous-catégorie.");
  }
  let current: string | null = proposedParentId;
  while (current) {
    const parent: { id: string; parentId: string | null } | null = await app.prisma.category.findFirst({
      where: { id: current },
      select: { id: true, parentId: true },
    });
    if (!parent) break;
    if (parent.id === categoryId) {
      throw new ValidationError("Ce déplacement créerait une boucle dans l'arborescence des catégories.");
    }
    current = parent.parentId;
  }
}

export default async function categoriesRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get("/", async (request, reply) => {
    const categories = await app.prisma.category.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    reply.send({ categories });
  });

  app.post("/", async (request, reply) => {
    const input = createCategorySchema.parse(request.body);
    if (input.parentId) {
      const parent = await app.prisma.category.findFirst({
        where: { id: input.parentId },
      });
      if (!parent) throw new NotFoundError("Catégorie parente");
    }
    const maxPosition = await app.prisma.category.aggregate({
      where: { parentId: input.parentId ?? null },
      _max: { position: true },
    });
    const category = await app.prisma.category.create({
      data: {
        userId: request.user!.id,
        name: input.name,
        parentId: input.parentId ?? null,
        position: (maxPosition._max.position ?? -1) + 1,
      },
    });
    reply.status(201).send({ category });
  });

  app.patch("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = updateCategorySchema.parse(request.body);

    const existing = await app.prisma.category.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Catégorie");

    if (input.parentId) {
      await assertNoCycle(app, id, input.parentId);
    }

    const category = await app.prisma.category.update({
      where: { id },
      data: { name: input.name, parentId: input.parentId },
    });
    reply.send({ category });
  });

  app.delete("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await app.prisma.category.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Catégorie");

    await app.prisma.category.delete({ where: { id } });
    reply.status(204).send();
  });

  app.post("/reorder", async (request, reply) => {
    const { orderedIds } = reorderCategoriesSchema.parse(request.body);
    await app.prisma.$transaction(
      orderedIds.map((id, index) =>
        app.prisma.category.updateMany({
          where: { id },
          data: { position: index },
        }),
      ),
    );
    reply.send({ ok: true });
  });
}
