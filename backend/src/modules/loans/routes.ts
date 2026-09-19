import type { FastifyInstance } from "fastify";
import { listBorrowersQuerySchema, listLoansQuerySchema } from "./schemas.js";

const CLOTHING_ITEM_SELECT = {
  id: true,
  name: true,
  reference: true,
  category: { select: { id: true, name: true } },
};

const LOAN_INCLUDE = {
  clothingItem: { select: CLOTHING_ITEM_SELECT },
  person: { select: { id: true, name: true, group: true, ageGroup: true } },
};

/** Recherche des prêts par personne, en cours et passés (onglet « Emprunts »). */
export default async function loansRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.get("/", async (request, reply) => {
    const { search, personId, page, pageSize } = listLoansQuerySchema.parse(request.query);
    const where = personId
      ? { personId }
      : { person: { name: { contains: search!, mode: "insensitive" as const } } };

    const [loans, total] = await Promise.all([
      app.prisma.loan.findMany({
        where,
        orderBy: [{ returnedAt: { sort: "asc", nulls: "first" } }, { lentAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: LOAN_INCLUDE,
      }),
      app.prisma.loan.count({ where }),
    ]);

    reply.send({
      loans: loans.map(({ person, ...loan }) => ({ ...loan, person, borrowerName: person.name })),
      total,
      page,
      pageSize,
    });
  });

  /** Une ligne par personne ayant au moins un prêt en cours, par ordre alphabétique :
   * c'est la vue par défaut de l'onglet Emprunts. */
  app.get("/current-borrowers", async (request, reply) => {
    const people = await app.prisma.person.findMany({
      where: { loans: { some: { returnedAt: null } } },
      select: {
        id: true,
        name: true,
        group: true,
        ageGroup: true,
        loans: { where: { returnedAt: null }, select: { lentAt: true }, orderBy: { lentAt: "asc" }, take: 1 },
        _count: { select: { loans: { where: { returnedAt: null } } } },
      },
      orderBy: { name: "asc" },
    });

    reply.send({
      borrowers: people.map((person) => ({
        id: person.id,
        name: person.name,
        group: person.group,
        ageGroup: person.ageGroup,
        itemCount: person._count.loans,
        since: person.loans[0]?.lentAt ?? null,
      })),
    });
  });

  app.get("/borrowers", async (request, reply) => {
    const { search } = listBorrowersQuerySchema.parse(request.query);
    const rows = await app.prisma.person.findMany({
      where: search ? { name: { contains: search, mode: "insensitive" as const } } : {},
      select: { name: true },
      orderBy: { name: "asc" },
      take: 20,
    });

    reply.send({ borrowers: rows.map((r) => r.name) });
  });
}
