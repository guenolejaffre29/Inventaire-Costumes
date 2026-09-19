import type { FastifyInstance } from "fastify";
import { getDummyHash, hashSecret, verifySecret } from "../../lib/password.js";
import { UnauthorizedError } from "../../lib/errors.js";
import { assertCsrfHeader } from "../../plugins/auth-guard.js";
import { activateSchema, changePasswordSchema, loginSchema } from "./schemas.js";
import {
  assertNotLockedOut,
  consumeConnectionCode,
  createSessionForUser,
  recordLoginAttempt,
  revokeAllSessions,
  revokeCurrentSession,
} from "./service.js";

function sanitizeUser(user: {
  id: string;
  email: string;
  displayName: string;
  role: string;
  tutorialSeenAt: Date | null;
}) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    // Le front ouvre le guide de démarrage dès cette réponse : il doit être présent ici,
    // et pas seulement sur /me, sinon la toute première connexion passerait à côté.
    hasSeenTutorial: user.tutorialSeenAt !== null,
  };
}

export default async function authRoutes(app: FastifyInstance) {
  app.post(
    "/login",
    // Limite par IP volontairement large : la protection anti-brute-force réelle est le
    // verrouillage par compte (assertNotLockedOut, 5 échecs/15min). Un plafond bas ici
    // pénaliserait plusieurs utilisateurs légitimes partageant la même IP (foyer/bureau).
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { email, password } = loginSchema.parse(request.body);
      await assertNotLockedOut(app.prisma, email);

      const user = await app.prisma.user.findUnique({ where: { email } });
      const hashToCheck = user?.passwordHash ?? (await getDummyHash());
      const passwordValid = await verifySecret(hashToCheck, password);

      if (!user || !passwordValid || !user.isActive) {
        await recordLoginAttempt(app.prisma, email, request.ip, false);
        throw new UnauthorizedError("Email ou mot de passe incorrect.");
      }

      if (!user.activatedAt) {
        await recordLoginAttempt(app.prisma, email, request.ip, false);
        throw new UnauthorizedError(
          "Ce compte n'est pas encore activé. Utilisez le code de connexion qui vous a été communiqué.",
        );
      }

      await recordLoginAttempt(app.prisma, email, request.ip, true);
      await createSessionForUser(app.prisma, request, reply, user.id);

      reply.send({ user: sanitizeUser(user) });
    },
  );

  app.post(
    "/activate",
    // Même logique de plafond large qu'au login : les codes ont une entropie suffisante
    // (14 caractères) pour ne pas nécessiter de verrouillage par compte en plus.
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { email, code, newPassword } = activateSchema.parse(request.body);

      const user = await consumeConnectionCode(app.prisma, email, code);
      if (!user || !user.isActive) {
        throw new UnauthorizedError("Code invalide ou expiré.");
      }

      await app.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashSecret(newPassword), activatedAt: user.activatedAt ?? new Date() },
      });

      // Un code de connexion agit comme une réinitialisation : par sécurité, toute session
      // existante ailleurs est révoquée avant d'ouvrir la nouvelle.
      await revokeAllSessions(app.prisma, user.id);
      await createSessionForUser(app.prisma, request, reply, user.id);

      reply.send({ user: sanitizeUser(user) });
    },
  );

  app.post("/logout", async (request, reply) => {
    assertCsrfHeader(request);
    await revokeCurrentSession(app.prisma, request, reply);
    reply.send({ ok: true });
  });

  app.get("/me", { preHandler: app.authenticate }, async (request, reply) => {
    reply.send({ user: request.user });
  });

  /** Marque le guide de démarrage comme vu : il ne se relancera plus tout seul,
   * y compris depuis un autre appareil. Rejouable à la demande depuis les Paramètres. */
  app.post("/tutorial-seen", { preHandler: app.authenticate }, async (request, reply) => {
    await app.prisma.user.update({
      where: { id: request.user!.id },
      data: { tutorialSeenAt: new Date() },
    });
    reply.send({ ok: true });
  });

  app.post("/change-password", { preHandler: app.authenticate }, async (request, reply) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(request.body);
    const user = await app.prisma.user.findUniqueOrThrow({ where: { id: request.user!.id } });

    const currentValid = await verifySecret(user.passwordHash, currentPassword);
    if (!currentValid) {
      throw new UnauthorizedError("Mot de passe actuel incorrect.");
    }

    const newHash = await hashSecret(newPassword);
    await app.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    reply.send({ ok: true });
  });
}
