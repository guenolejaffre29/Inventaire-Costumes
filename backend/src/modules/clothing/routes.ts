import type { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { logActivity } from "../../lib/activity-log.js";
import { toCsv } from "../../lib/csv.js";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { countActiveLoans, createLoan, returnLoan } from "../../lib/loans.js";
import { buildReference } from "../../lib/reference.js";
import { importClothesFromCsv } from "./import.js";
import {
  adjustQuantitySchema,
  createClothingSchema,
  createLoanSchema,
  importClothingSchema,
  listClothingQuerySchema,
  updateClothingSchema,
} from "./schemas.js";

const CLOTHING_INCLUDE = {
  category: true,
  condition: true,
  location: true,
  loans: {
    where: { returnedAt: null },
    orderBy: { lentAt: "asc" as const },
    select: { id: true, lentAt: true, person: { select: { id: true, name: true } } },
  },
};

interface ActiveLoanRow {
  id: string;
  lentAt: Date;
  person: { id: string; name: string };
}

/** Ajoute la disponibilité (quantité actuellement en inventaire, pas la quantité totale possédée)
 * et la liste des emprunteurs en cours, dérivées des prêts ouverts sur l'article. */
function withAvailability<T extends { quantity: number; loans: ActiveLoanRow[] }>(item: T) {
  const { loans, ...rest } = item;
  return {
    ...rest,
    availableQuantity: item.quantity - loans.length,
    activeLoans: loans.map((loan) => ({
      id: loan.id,
      lentAt: loan.lentAt,
      personId: loan.person.id,
      borrowerName: loan.person.name,
    })),
  };
}

export default async function clothingRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get("/export.csv", async (request, reply) => {
    const items = await app.prisma.clothingItem.findMany({
      include: CLOTHING_INCLUDE,
      orderBy: { name: "asc" },
    });

    const csv = toCsv(
      [
        "reference",
        "nom",
        "categorie",
        "etat",
        "emplacement",
        "quantite",
        "valeur_estimee",
        "disponible",
        "emprunte_par",
        "description",
      ],
      items.map((item) => [
        item.reference,
        item.name,
        item.category?.name ?? "",
        item.condition?.name ?? "",
        item.location?.name ?? "",
        item.quantity,
        item.estimatedValue ?? "",
        item.quantity - item.loans.length,
        item.loans.map((l) => l.person.name).join("; "),
        item.description ?? "",
      ]),
    );

    reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="inventaire-${new Date().toISOString().slice(0, 10)}.csv"`)
      .send(csv);
  });

  app.post("/import", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { csv } = importClothingSchema.parse(request.body);
    const summary = await importClothesFromCsv(app.prisma, request.user!.id, csv);
    reply.send(summary);
  });

  app.get("/", async (request, reply) => {
    const query = listClothingQuerySchema.parse(request.query);

    // « disponible » = au moins une pièce en rayon (ex. 7 chapeaux sur 10, 3 étant prêtés) ;
    // « prêté » = au moins une pièce sortie. Un article partiellement prêté est donc dans les
    // deux listes, comme l'indique son « 7/10 ». Prisma ne sait pas comparer la quantité au
    // nombre de prêts en cours : on récupère d'abord les articles sans aucune pièce en rayon.
    const unavailableIds =
      query.status === "available"
        ? (
            await app.prisma.$queryRaw<{ id: string }[]>`
              SELECT ci.id FROM clothing_items ci
              LEFT JOIN loans l ON l.clothing_item_id = ci.id AND l.returned_at IS NULL
              GROUP BY ci.id, ci.quantity
              HAVING COUNT(l.id) >= ci.quantity`
          ).map((row) => row.id)
        : undefined;

    const where: Prisma.ClothingItemWhereInput = {
      categoryId: query.categoryId,
      locationId: query.locationId,
      conditionId: query.conditionId,
      quantity: query.lowStock ? { lte: 2 } : undefined,
      id: unavailableIds ? { notIn: unavailableIds } : undefined,
      loans: query.status === "lent" ? { some: { returnedAt: null } } : undefined,
    };

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        { reference: { contains: term, mode: "insensitive" } },
      ];
    }

    const orderBy: Prisma.ClothingItemOrderByWithRelationInput = { [query.sortBy]: query.sortOrder };

    const [items, total] = await Promise.all([
      app.prisma.clothingItem.findMany({
        where,
        include: CLOTHING_INCLUDE,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      app.prisma.clothingItem.count({ where }),
    ]);

    reply.send({ items: items.map(withAvailability), total, page: query.page, pageSize: query.pageSize });
  });

  app.get("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const item = await app.prisma.clothingItem.findFirst({
      where: { id },
      include: CLOTHING_INCLUDE,
    });
    if (!item) throw new NotFoundError("Costume");
    reply.send({ item: withAvailability(item) });
  });

  app.get("/:id/movements", async (request, reply) => {
    const { id } = request.params as { id: string };
    const item = await app.prisma.clothingItem.findFirst({ where: { id } });
    if (!item) throw new NotFoundError("Costume");

    const movements = await app.prisma.inventoryMovement.findMany({
      where: { clothingItemId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    reply.send({ movements: movements.map((m) => ({ ...m, id: m.id.toString() })) });
  });

  app.post("/", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const input = createClothingSchema.parse(request.body);
    const userId = request.user!.id;

    let reference = input.reference;
    if (reference) {
      const duplicate = await app.prisma.clothingItem.findFirst({ where: { reference } });
      if (duplicate) throw new ConflictError(`La référence « ${reference} » est déjà utilisée.`);
    } else {
      const existingReferences = await app.prisma.clothingItem.findMany({
        select: { reference: true },
      });
      reference = buildReference(input.name, new Set(existingReferences.map((r) => r.reference)));
    }

    const item = await app.prisma.$transaction(async (tx) => {
      const created = await tx.clothingItem.create({
        data: { ...input, userId, reference },
        include: CLOTHING_INCLUDE,
      });
      if (created.quantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            clothingItemId: created.id,
            userId,
            delta: created.quantity,
            reason: "Création de l'article",
          },
        });
      }
      return created;
    });

    await logActivity(app.prisma, {
      userId,
      entityType: "clothing_item",
      entityId: item.id,
      action: "create",
      summary: `${request.user!.displayName} a ajouté « ${item.name} »`,
    });

    reply.status(201).send({ item: withAvailability(item) });
  });

  app.patch("/:id", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = updateClothingSchema.parse(request.body);
    const userId = request.user!.id;

    const existing = await app.prisma.clothingItem.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Costume");

    if (input.reference !== undefined && input.reference !== existing.reference) {
      const duplicate = await app.prisma.clothingItem.findFirst({
        where: { reference: input.reference, id: { not: id } },
      });
      if (duplicate) throw new ConflictError(`La référence « ${input.reference} » est déjà utilisée.`);
    }

    const { quantity: newQuantity, ...rest } = input;

    if (newQuantity !== undefined && newQuantity !== existing.quantity) {
      const activeLoanCount = await countActiveLoans(app.prisma, id);
      if (newQuantity < activeLoanCount) {
        throw new ValidationError(
          `Impossible de descendre à ${newQuantity} : ${activeLoanCount} pièce(s) actuellement prêtée(s).`,
        );
      }
    }

    const item = await app.prisma.$transaction(async (tx) => {
      if (newQuantity !== undefined && newQuantity !== existing.quantity) {
        await tx.inventoryMovement.create({
          data: {
            clothingItemId: id,
            userId,
            delta: newQuantity - existing.quantity,
            reason: "Ajustement manuel",
          },
        });
      }
      return tx.clothingItem.update({
        where: { id },
        data: { ...rest, quantity: newQuantity },
        include: CLOTHING_INCLUDE,
      });
    });

    await logActivity(app.prisma, {
      userId,
      entityType: "clothing_item",
      entityId: item.id,
      action: "update",
      summary: `${request.user!.displayName} a modifié « ${item.name} »`,
    });

    reply.send({ item: withAvailability(item) });
  });

  app.post("/:id/adjust-quantity", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { delta, reason } = adjustQuantitySchema.parse(request.body);
    const userId = request.user!.id;

    const existing = await app.prisma.clothingItem.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Costume");

    const newQuantity = existing.quantity + delta;
    if (newQuantity < 0) {
      throw new ValidationError("Le stock ne peut pas devenir négatif.");
    }
    if (delta < 0) {
      const activeLoanCount = await countActiveLoans(app.prisma, id);
      if (newQuantity < activeLoanCount) {
        throw new ValidationError(
          `Impossible de descendre à ${newQuantity} : ${activeLoanCount} pièce(s) actuellement prêtée(s).`,
        );
      }
    }

    const item = await app.prisma.$transaction(async (tx) => {
      await tx.inventoryMovement.create({
        data: { clothingItemId: id, userId, delta, reason: reason ?? (delta > 0 ? "Ajout de stock" : "Retrait de stock") },
      });
      return tx.clothingItem.update({ where: { id }, data: { quantity: newQuantity }, include: CLOTHING_INCLUDE });
    });

    reply.send({ item: withAvailability(item) });
  });

  app.post("/:id/loans", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { personId } = createLoanSchema.parse(request.body);
    const userId = request.user!.id;

    const existing = await app.prisma.clothingItem.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Costume");

    const person = await app.prisma.person.findFirst({ where: { id: personId } });
    if (!person) throw new NotFoundError("Personne");

    const activeLoanCount = await countActiveLoans(app.prisma, id);
    if (activeLoanCount >= existing.quantity) {
      throw new ValidationError("Plus aucune pièce disponible pour cet article.");
    }

    const loan = await createLoan(app.prisma, { clothingItemId: id, userId, personId, lentAt: new Date() });
    await logActivity(app.prisma, {
      userId,
      entityType: "loan",
      entityId: loan.id,
      action: "create",
      summary: `${request.user!.displayName} a prêté « ${existing.name} » à ${person.name}`,
    });

    const item = await app.prisma.clothingItem.findFirstOrThrow({ where: { id }, include: CLOTHING_INCLUDE });
    reply.status(201).send({ item: withAvailability(item) });
  });

  app.post("/:id/loans/:loanId/return", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id, loanId } = request.params as { id: string; loanId: string };
    const userId = request.user!.id;

    const existing = await app.prisma.clothingItem.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Costume");

    const loan = await app.prisma.loan.findFirst({
      where: { id: loanId, clothingItemId: id },
      include: { person: { select: { name: true } } },
    });
    if (!loan) throw new NotFoundError("Prêt");
    if (loan.returnedAt) throw new ValidationError("Ce prêt a déjà été rendu.");

    await returnLoan(app.prisma, loanId, new Date());
    await logActivity(app.prisma, {
      userId,
      entityType: "loan",
      entityId: loanId,
      action: "update",
      summary: `${request.user!.displayName} a enregistré le retour de « ${existing.name} » par ${loan.person.name}`,
    });

    const item = await app.prisma.clothingItem.findFirstOrThrow({ where: { id }, include: CLOTHING_INCLUDE });
    reply.send({ item: withAvailability(item) });
  });

  /** Annule un retour enregistré par erreur : le prêt redevient « en cours », avec sa date de
   * sortie d'origine (plutôt qu'un nouveau prêt daté de maintenant). */
  app.post("/:id/loans/:loanId/undo-return", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id, loanId } = request.params as { id: string; loanId: string };
    const userId = request.user!.id;

    const existing = await app.prisma.clothingItem.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Costume");

    const loan = await app.prisma.loan.findFirst({
      where: { id: loanId, clothingItemId: id },
      include: { person: { select: { name: true } } },
    });
    if (!loan) throw new NotFoundError("Prêt");
    if (!loan.returnedAt) throw new ValidationError("Ce prêt est déjà en cours.");

    const activeLoanCount = await countActiveLoans(app.prisma, id);
    if (activeLoanCount >= existing.quantity) {
      throw new ValidationError("Cette pièce a déjà été prêtée à nouveau : impossible d'annuler le retour.");
    }

    await app.prisma.loan.update({ where: { id: loanId }, data: { returnedAt: null } });
    await logActivity(app.prisma, {
      userId,
      entityType: "loan",
      entityId: loanId,
      action: "update",
      summary: `${request.user!.displayName} a annulé le retour de « ${existing.name} » par ${loan.person.name}`,
    });

    const item = await app.prisma.clothingItem.findFirstOrThrow({ where: { id }, include: CLOTHING_INCLUDE });
    reply.send({ item: withAvailability(item) });
  });

  app.delete("/:id", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.id;

    const existing = await app.prisma.clothingItem.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Costume");

    await app.prisma.clothingItem.delete({ where: { id } });

    await logActivity(app.prisma, {
      userId,
      entityType: "clothing_item",
      entityId: id,
      action: "delete",
      summary: `${request.user!.displayName} a supprimé « ${existing.name} »`,
    });

    reply.status(204).send();
  });
}
