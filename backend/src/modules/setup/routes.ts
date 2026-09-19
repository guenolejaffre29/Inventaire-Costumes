import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { assertCsrfHeader } from "../../plugins/auth-guard.js";
import { seedDefaultsForUser } from "../../lib/defaults.js";
import { ConflictError } from "../../lib/errors.js";
import { generateUnusablePasswordHash } from "../../lib/password.js";
import { issueConnectionCode } from "../auth/service.js";
import { countUsers, importSeedData, readSeedData } from "./service.js";

const setupSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(1).max(120),
  /** « seed » reprend l'inventaire livré, « empty » démarre un inventaire vierge. */
  mode: z.enum(["seed", "empty"]),
});

/**
 * Premier lancement d'un déploiement. Ces routes ne sont PAS authentifiées — elles ne peuvent
 * pas l'être, puisqu'aucun compte n'existe encore — mais elles ne répondent que tant que la
 * base ne contient aucun utilisateur. Dès que le compte fondateur est créé, elles se ferment
 * définitivement.
 */
export default async function setupRoutes(app: FastifyInstance) {
  app.get("/status", async (_request, reply) => {
    const seed = readSeedData();
    reply.send({
      needsSetup: (await countUsers(app.prisma)) === 0,
      seed: seed ? { label: seed.label, exportedAt: seed.exportedAt, summary: seed.summary } : null,
    });
  });

  app.post(
    "/",
    // Le seul point d'entrée non authentifié qui écrit : on le limite comme le login.
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      assertCsrfHeader(request);
      const input = setupSchema.parse(request.body);

      if ((await countUsers(app.prisma)) > 0) {
        throw new ConflictError("Cette installation est déjà configurée.");
      }

      const seed = input.mode === "seed" ? readSeedData() : null;
      if (input.mode === "seed" && !seed) {
        throw new ConflictError("Aucun inventaire de départ n'est livré avec cette application.");
      }

      const passwordHash = await generateUnusablePasswordHash();

      const user = await app.prisma.$transaction(
        async (tx) => {
          // Re-vérification dans la transaction : deux appels simultanés ne peuvent pas
          // créer deux comptes fondateurs.
          if ((await tx.user.count()) > 0) {
            throw new ConflictError("Cette installation est déjà configurée.");
          }

          const created = await tx.user.create({
            data: {
              email: input.email,
              displayName: input.displayName,
              // Le compte fondateur est le superadministrateur de l'installation.
              role: "superadmin",
              passwordHash,
              activatedAt: null,
            },
          });

          if (seed) {
            await importSeedData(tx, seed, created.id);
          } else {
            await seedDefaultsForUser(tx, created.id);
          }

          await tx.activityLog.create({
            data: {
              userId: created.id,
              entityType: "user",
              entityId: created.id,
              action: "create",
              summary:
                seed !== null
                  ? `Installation configurée avec l'inventaire livré (${seed.summary.clothingItems} costumes)`
                  : "Installation configurée avec un inventaire vierge",
            },
          });

          return created;
        },
        { timeout: 120_000 },
      );

      const activationCode = await issueConnectionCode(app.prisma, user.id, "initial_activation", null);

      reply.status(201).send({
        user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role },
        activationCode,
      });
    },
  );
}
