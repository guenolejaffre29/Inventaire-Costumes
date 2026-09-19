import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError, ForbiddenError } from "../lib/errors.js";

export type Role = "superadmin" | "admin" | "member";

/** Le superadmin a tous les droits d'un administrateur, plus la gestion des comptes admin. */
export function isAdminRole(role: Role | undefined): boolean {
  return role === "admin" || role === "superadmin";
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  /** false tant que la personne n'a pas terminé ou passé le guide de démarrage. */
  hasSeenTutorial: boolean;
}

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthUser;
  }
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireSuperAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const SESSION_COOKIE_NAME = "session_id";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * SameSite=Lax protège déjà contre l'essentiel du CSRF, mais on exige en plus
 * un header custom sur toute requête mutante : un <form> HTML classique ne
 * peut pas l'envoyer, ce qui bloque les soumissions cross-site résiduelles.
 */
export function assertCsrfHeader(request: FastifyRequest): void {
  if (MUTATING_METHODS.has(request.method) && request.headers["x-requested-with"] !== "inventory-app") {
    throw new ForbiddenError("Requête refusée (en-tête de sécurité manquant).");
  }
}

export default fp(async (app: FastifyInstance) => {
  app.decorate("authenticate", async (request: FastifyRequest, _reply: FastifyReply) => {
    assertCsrfHeader(request);

    const cookieValue = request.cookies[SESSION_COOKIE_NAME];
    if (!cookieValue) {
      throw new UnauthorizedError();
    }

    const unsigned = request.unsignCookie(cookieValue);
    if (!unsigned.valid || !unsigned.value) {
      throw new UnauthorizedError();
    }

    const session = await app.prisma.session.findUnique({
      where: { id: unsigned.value },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedError();
    }

    if (!session.user.isActive) {
      throw new UnauthorizedError("Compte désactivé.");
    }

    request.user = {
      id: session.user.id,
      email: session.user.email,
      displayName: session.user.displayName,
      role: session.user.role,
      hasSeenTutorial: session.user.tutorialSeenAt !== null,
    };
  });

  app.decorate("requireAdmin", async (request: FastifyRequest, _reply: FastifyReply) => {
    if (!isAdminRole(request.user?.role)) {
      throw new ForbiddenError("Réservé aux administrateurs.");
    }
  });

  app.decorate("requireSuperAdmin", async (request: FastifyRequest, _reply: FastifyReply) => {
    if (request.user?.role !== "superadmin") {
      throw new ForbiddenError("Réservé au superadministrateur.");
    }
  });
});
