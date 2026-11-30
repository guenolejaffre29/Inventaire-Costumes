import { z } from "zod";

/** Deux façons de cibler des prêts : une recherche textuelle (plusieurs personnes possibles)
 * ou une personne précise par son identifiant (exact, pour les liens internes). */
export const listLoansQuerySchema = z
  .object({
    search: z.string().min(1).max(200).optional(),
    personId: z.string().uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((query) => query.search !== undefined || query.personId !== undefined, {
    message: "Indiquez une recherche ou une personne.",
  });

export const listBorrowersQuerySchema = z.object({
  search: z.string().max(200).optional(),
});

/** Tous les prêts en cours (onglet « Prêts »), filtrables par personne ou par costume. */
export const listActiveLoansQuerySchema = z.object({
  search: z.string().max(200).optional(),
});
