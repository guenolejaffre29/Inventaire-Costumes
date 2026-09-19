import type { FastifyInstance } from "fastify";
import { seedDefaultsForUser } from "../../lib/defaults.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { generateUnusablePasswordHash } from "../../lib/password.js";
import { issueConnectionCode, revokeAllSessions } from "../auth/service.js";
import { createUserSchema, updateUserSchema } from "./schemas.js";

function sanitizeUser(user: {
  id: string;
  email: string;
  displayName: string;
  role: string;
  isActive: boolean;
  activatedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    isActive: user.isActive,
    isActivated: user.activatedAt !== null,
    createdAt: user.createdAt,
  };
}

export default async function usersRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);
  app.addHook("preHandler", app.requireAdmin);

  /**
   * Hiérarchie des comptes : un administrateur ordinaire gère les membres, le superadmin est
   * le seul à gérer les administrateurs. Son propre compte n'est modifiable par personne
   * d'autre que lui (via ses paramètres), ce qui le rend insupprimable et indéclassable.
   */
  function assertCanManage(actor: { id: string; role: string }, target: { id: string; role: string }): void {
    if (target.role === "superadmin" && target.id !== actor.id) {
      throw new ForbiddenError("Le compte superadministrateur ne peut être géré que par lui-même.");
    }
    if (target.role === "admin" && actor.role !== "superadmin") {
      throw new ForbiddenError("Seul le superadministrateur peut gérer les comptes administrateurs.");
    }
  }

  app.get("/", async (_request, reply) => {
    const users = await app.prisma.user.findMany({ orderBy: { createdAt: "asc" } });
    reply.send({ users: users.map(sanitizeUser) });
  });

  app.post("/", async (request, reply) => {
    const input = createUserSchema.parse(request.body);

    const existing = await app.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictError("Un compte existe déjà avec cet email.");
    }

    if (input.role === "admin" && request.user!.role !== "superadmin") {
      throw new ForbiddenError("Seul le superadministrateur peut créer un compte administrateur.");
    }

    const user = await app.prisma.user.create({
      data: {
        email: input.email,
        displayName: input.displayName,
        role: input.role,
        passwordHash: await generateUnusablePasswordHash(),
        activatedAt: null,
      },
    });

    await seedDefaultsForUser(app.prisma, user.id);

    const activationCode = await issueConnectionCode(app.prisma, user.id, "initial_activation", request.user!.id);

    await app.prisma.activityLog.create({
      data: {
        userId: request.user!.id,
        entityType: "user",
        entityId: user.id,
        action: "create",
        summary: `${request.user!.displayName} a créé le compte de ${user.displayName}`,
      },
    });

    // Le code de connexion n'est renvoyé qu'une seule fois, à l'admin qui crée le compte : seul
    // son hash Argon2id est stocké, il ne peut plus être retrouvé une fois cette réponse envoyée.
    reply.status(201).send({ user: sanitizeUser(user), activationCode });
  });

  app.patch("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = updateUserSchema.parse(request.body);

    const target = await app.prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundError("Ce compte n'existe pas (ou plus).");
    }
    assertCanManage(request.user!, target);
    // Promouvoir quelqu'un administrateur revient à gérer un compte admin.
    if (input.role === "admin" && request.user!.role !== "superadmin") {
      throw new ForbiddenError("Seul le superadministrateur peut nommer un administrateur.");
    }
    // Le superadmin ne peut pas se déclasser ni se désactiver : l'installation se retrouverait
    // sans superadministrateur, et le rôle n'est pas réattribuable depuis l'application.
    if (target.role === "superadmin" && (input.role !== undefined || input.isActive === false)) {
      throw new ConflictError("Le rôle du compte superadministrateur ne peut pas être modifié.");
    }

    const user = await app.prisma.user.update({ where: { id }, data: input });

    if (input.isActive === false) {
      await revokeAllSessions(app.prisma, id);
    }

    await app.prisma.activityLog.create({
      data: {
        userId: request.user!.id,
        entityType: "user",
        entityId: user.id,
        action: "update",
        summary: `${request.user!.displayName} a modifié le compte de ${user.displayName}`,
      },
    });

    reply.send({ user: sanitizeUser(user) });
  });

  /**
   * Suppression définitive d'un compte. Ce que la personne a créé (costumes, catégories,
   * emprunts, journal…) reste dans l'inventaire commun : seul le lien vers son compte est
   * détaché (`user_id` passe à NULL), sans quoi supprimer un compte effacerait tout
   * l'inventaire qu'il a saisi.
   *
   * Les sessions sont révoquées dans la foulée : si la personne est hors ligne avec des
   * actions en attente, celles-ci seront refusées à la synchronisation et ne seront donc
   * pas prises en compte — c'est le comportement voulu.
   */
  app.delete("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };

    if (id === request.user!.id) {
      throw new ConflictError("Vous ne pouvez pas supprimer votre propre compte.");
    }

    const user = await app.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundError("Ce compte n'existe pas (ou plus).");
    }

    assertCanManage(request.user!, user);

    // Il reste forcément un administrateur après l'opération : seul un admin peut appeler
    // cette route, et il ne peut pas se supprimer lui-même (refus ci-dessus). Le superadmin,
    // lui, n'est supprimable par personne.

    await revokeAllSessions(app.prisma, id);
    await app.prisma.user.delete({ where: { id } });

    await app.prisma.activityLog.create({
      data: {
        userId: request.user!.id,
        entityType: "user",
        entityId: id,
        action: "delete",
        summary: `${request.user!.displayName} a supprimé le compte de ${user.displayName}`,
      },
    });

    reply.send({ ok: true });
  });

  app.post("/:id/reset-password", async (request, reply) => {
    const { id } = request.params as { id: string };

    const target = await app.prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundError("Ce compte n'existe pas (ou plus).");
    }
    assertCanManage(request.user!, target);

    // Déclenchée par un admin (pas un "mot de passe oublié" en libre-service) : l'ancien mot de
    // passe est invalidé immédiatement, comme les sessions, pas seulement au moment où la
    // personne utilisera le nouveau code.
    //
    // C'est ce qui remplace « voir le mot de passe de quelqu'un » : le superadmin peut rendre
    // l'accès à n'importe quel compte sans qu'aucun mot de passe existant ne soit lisible.
    const user = await app.prisma.user.update({
      where: { id },
      data: { passwordHash: await generateUnusablePasswordHash() },
    });
    const activationCode = await issueConnectionCode(app.prisma, id, "password_reset", request.user!.id);
    await revokeAllSessions(app.prisma, id);

    reply.send({ user: sanitizeUser(user), activationCode });
  });
}
