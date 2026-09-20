import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { assertCsrfHeader } from "../../plugins/auth-guard.js";
import { seedDefaultsForUser } from "../../lib/defaults.js";
import { ConflictError, ForbiddenError } from "../../lib/errors.js";
import { generateUnusablePasswordHash } from "../../lib/password.js";
import { issueConnectionCode } from "../auth/service.js";
import { countUsers, importSeedData, readSeedData } from "./service.js";

const setupSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(1).max(120),
  /** « seed » reprend l'inventaire livré, « empty » démarre un inventaire vierge. */
  mode: z.enum(["seed", "empty"]),
  /** Requis seulement si SETUP_TOKEN est défini côté serveur (voir requiredSetupToken()). */
  token: z.string().optional(),
});

/**
 * `SETUP_TOKEN` est optionnel et lu directement dans `process.env` (pas via le `env` validé au
 * démarrage) : ainsi une installation déjà déployée sans cette variable continue de fonctionner
 * telle quelle, et l'ajouter ou la retirer ne demande pas de redéployer autre chose.
 *
 * Sans lui, n'importe qui connaissant l'URL avant vous peut remplir ce formulaire et devenir
 * le superadministrateur définitif de l'installation (c'est ce qui est arrivé le temps qu'un
 * ami teste le lien). En la définissant, vous gardez la main : vous seul connaissez le code à
 * saisir sur l'écran de configuration.
 */
function requiredSetupToken(): string | null {
  const value = process.env.SETUP_TOKEN;
  return value && value.length > 0 ? value : null;
}

function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  // timingSafeEqual exige des tampons de même longueur : un code d'une mauvaise longueur
  // n'est jamais le bon, pas la peine de comparer plus finement.
  return a.length === b.length && timingSafeEqual(a, b);
}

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
      // N'indique jamais le code lui-même, seulement s'il faut en saisir un.
      requiresToken: requiredSetupToken() !== null,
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

      const expectedToken = requiredSetupToken();
      if (expectedToken !== null && !tokensMatch(input.token ?? "", expectedToken)) {
        throw new ForbiddenError("Code d'installation invalide.");
      }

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
