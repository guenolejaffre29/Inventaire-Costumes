import type { FastifyInstance } from "fastify";
import { logActivity } from "../../lib/activity-log.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { createPersonSchema, depositCheckSchema, updatePersonSchema } from "./schemas.js";

const PERSON_SELECT = {
  id: true,
  name: true,
  group: true,
  ageGroup: true,
  depositCheck: true,
  loans: { select: { returnedAt: true } },
};

/** Sépare les prêts en cours (qui bloquent la suppression) des prêts rendus (qui ne la
 * bloquent pas : la personne peut partir avec son historique). */
function withLoanCounts<T extends { loans: { returnedAt: Date | null }[] }>(person: T) {
  const { loans, ...rest } = person;
  return {
    ...rest,
    activeLoanCount: loans.filter((loan) => loan.returnedAt === null).length,
    pastLoanCount: loans.filter((loan) => loan.returnedAt !== null).length,
  };
}

/** Référentiel des personnes à qui l'on prête des costumes (onglet « Personnes »). */
export default async function peopleRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get("/", async (request, reply) => {
    const people = await app.prisma.person.findMany({
      select: PERSON_SELECT,
      orderBy: { name: "asc" },
    });

    reply.send({ people: people.map(withLoanCounts) });
  });

  app.post("/", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const input = createPersonSchema.parse(request.body);
    const userId = request.user!.id;

    const existing = await app.prisma.person.findFirst({
      where: { name: { equals: input.name, mode: "insensitive" } },
      select: { name: true },
    });
    if (existing) {
      throw new ConflictError(`« ${existing.name} » existe déjà dans la liste des personnes.`);
    }

    const person = await app.prisma.person.create({
      data: { userId, name: input.name, group: input.group, ageGroup: input.ageGroup ?? null },
      select: PERSON_SELECT,
    });

    await logActivity(app.prisma, {
      userId,
      entityType: "person",
      entityId: person.id,
      action: "create",
      summary: `${request.user!.displayName} a ajouté la personne « ${person.name} »`,
    });

    reply.status(201).send({ person: withLoanCounts(person) });
  });

  app.patch("/:id", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = updatePersonSchema.parse(request.body);

    const existing = await app.prisma.person.findFirst({ where: { id } });
    if (!existing) throw new NotFoundError("Personne");

    const duplicate = await app.prisma.person.findFirst({
      where: { id: { not: id }, name: { equals: input.name, mode: "insensitive" } },
      select: { name: true },
    });
    if (duplicate) {
      throw new ConflictError(`« ${duplicate.name} » existe déjà dans la liste des personnes.`);
    }

    const person = await app.prisma.person.update({
      where: { id },
      data: { name: input.name, group: input.group, ageGroup: input.ageGroup ?? null },
      select: PERSON_SELECT,
    });

    await logActivity(app.prisma, {
      userId: request.user!.id,
      entityType: "person",
      entityId: id,
      action: "update",
      summary:
        existing.name === person.name
          ? `${request.user!.displayName} a modifié la fiche de « ${person.name} »`
          : `${request.user!.displayName} a renommé « ${existing.name} » en « ${person.name} »`,
    });

    reply.send({ person: withLoanCounts(person) });
  });

  // Route dédiée : la case se coche depuis la liste, sans repasser par le formulaire complet
  // (nom, groupe, tranche d'âge) qu'exige PATCH /:id.
  app.patch("/:id/caution", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { depositCheck } = depositCheckSchema.parse(request.body);

    const existing = await app.prisma.person.findFirst({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundError("Personne");

    const person = await app.prisma.person.update({
      where: { id },
      data: { depositCheck },
      select: PERSON_SELECT,
    });

    await logActivity(app.prisma, {
      userId: request.user!.id,
      entityType: "person",
      entityId: id,
      action: "update",
      summary: depositCheck
        ? `${request.user!.displayName} a noté le chèque de caution de « ${person.name} »`
        : `${request.user!.displayName} a retiré le chèque de caution de « ${person.name} »`,
    });

    reply.send({ person: withLoanCounts(person) });
  });

  app.delete("/:id", { preHandler: app.requireInventoryWrite }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const existing = await app.prisma.person.findFirst({
      where: { id },
      select: { name: true, _count: { select: { loans: { where: { returnedAt: null } } } } },
    });
    if (!existing) throw new NotFoundError("Personne");

    // Seuls les prêts en cours bloquent : tant qu'une pièce est dehors, on doit savoir chez qui.
    if (existing._count.loans > 0) {
      throw new ConflictError(
        `« ${existing.name} » a ${existing._count.loans} pièce(s) en cours d'emprunt : enregistrez leur retour avant de supprimer la fiche.`,
      );
    }

    // Les prêts déjà rendus partent avec la fiche (la contrainte SQL interdit de les laisser
    // orphelins, et cet historique n'a plus d'intérêt une fois la personne supprimée).
    await app.prisma.$transaction([
      app.prisma.loan.deleteMany({ where: { personId: id } }),
      app.prisma.person.delete({ where: { id } }),
    ]);

    await logActivity(app.prisma, {
      userId: request.user!.id,
      entityType: "person",
      entityId: id,
      action: "delete",
      summary: `${request.user!.displayName} a supprimé la personne « ${existing.name} »`,
    });
    reply.status(204).send();
  });
}
