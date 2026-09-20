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

  /**
   * Valeur estimée de l'inventaire, agrégée par catégorie. « Valeur estimée » d'une pièce
   * s'entend par exemplaire (voir modules/clothing) : la valeur d'un article est donc
   * `valeur_estimee × quantité`, et change avec le stock.
   *
   * Chaque catégorie porte sa valeur « directe » (articles qui lui sont rattachés) et sa
   * valeur « cumulée » (directe + celle de toutes ses sous-catégories) : les catégories comme
   * « Garçons » ne portent elles-mêmes aucun article (les pièces sont sur les sous-catégories),
   * la valeur cumulée est donc ce qu'il faut regarder pour ces nœuds racines.
   */
  app.get("/values", async (_request, reply) => {
    const [categories, items] = await Promise.all([
      app.prisma.category.findMany({
        select: { id: true, parentId: true },
        orderBy: [{ position: "asc" }, { name: "asc" }],
      }),
      app.prisma.clothingItem.findMany({
        select: { categoryId: true, quantity: true, estimatedValue: true },
      }),
    ]);

    interface Bucket {
      value: number;
      itemCount: number;
      quantity: number;
      unpricedCount: number;
    }
    const emptyBucket = (): Bucket => ({ value: 0, itemCount: 0, quantity: 0, unpricedCount: 0 });

    const direct = new Map<string | null, Bucket>();
    for (const item of items) {
      const bucket = direct.get(item.categoryId) ?? emptyBucket();
      bucket.itemCount += 1;
      bucket.quantity += item.quantity;
      if (item.estimatedValue === null) {
        bucket.unpricedCount += 1;
      } else {
        bucket.value += Number(item.estimatedValue) * item.quantity;
      }
      direct.set(item.categoryId, bucket);
    }

    const childrenByParent = new Map<string | null, string[]>();
    for (const category of categories) {
      const siblings = childrenByParent.get(category.parentId) ?? [];
      siblings.push(category.id);
      childrenByParent.set(category.parentId, siblings);
    }

    const total = new Map<string, Bucket>();
    function computeTotal(categoryId: string): Bucket {
      const cached = total.get(categoryId);
      if (cached) return cached;
      const own = direct.get(categoryId) ?? emptyBucket();
      const result = { ...own };
      for (const childId of childrenByParent.get(categoryId) ?? []) {
        const childTotal = computeTotal(childId);
        result.value += childTotal.value;
        result.itemCount += childTotal.itemCount;
        result.quantity += childTotal.quantity;
        result.unpricedCount += childTotal.unpricedCount;
      }
      total.set(categoryId, result);
      return result;
    }

    const values = categories.map((category) => {
      const directBucket = direct.get(category.id) ?? emptyBucket();
      const totalBucket = computeTotal(category.id);
      return {
        categoryId: category.id,
        directValue: directBucket.value,
        directItemCount: directBucket.itemCount,
        directQuantity: directBucket.quantity,
        directUnpricedCount: directBucket.unpricedCount,
        totalValue: totalBucket.value,
        totalItemCount: totalBucket.itemCount,
        totalQuantity: totalBucket.quantity,
        totalUnpricedCount: totalBucket.unpricedCount,
      };
    });

    const uncategorized = direct.get(null) ?? emptyBucket();
    const grandTotal = items.reduce(
      (sum, item) => sum + (item.estimatedValue === null ? 0 : Number(item.estimatedValue) * item.quantity),
      0,
    );

    reply.send({
      values,
      uncategorized: {
        value: uncategorized.value,
        itemCount: uncategorized.itemCount,
        quantity: uncategorized.quantity,
        unpricedCount: uncategorized.unpricedCount,
      },
      grandTotal,
    });
  });

  app.post("/", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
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

  app.patch("/:id", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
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

  app.delete("/:id", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await app.prisma.category.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Catégorie");

    await app.prisma.category.delete({ where: { id } });
    reply.status(204).send();
  });

  app.post("/reorder", { preHandler: app.requireTaxonomyWrite }, async (request, reply) => {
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
