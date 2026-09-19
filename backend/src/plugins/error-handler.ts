import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { AppError } from "../lib/errors.js";

declare module "fastify" {
  interface FastifyInstance {
    /** Défini uniquement quand le frontend est servi par l'API (voir plugins/static-frontend). */
    serveSpaFallback?: (reply: FastifyReply) => void;
  }
}

export default fp(async (app: FastifyInstance) => {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      reply.status(error.statusCode).send({ error: { code: error.code, message: error.message } });
      return;
    }

    if (error instanceof ZodError) {
      reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Données invalides.",
          details: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
        },
      });
      return;
    }

    if (error instanceof Error && "statusCode" in error && error.statusCode === 429) {
      reply.status(429).send({ error: { code: "TOO_MANY_REQUESTS", message: "Trop de requêtes." } });
      return;
    }

    // Erreur inattendue : on journalise le détail côté serveur mais on ne
    // renvoie jamais la stack ou le message brut au client.
    request.log.error({ err: error }, "Erreur non gérée");
    reply.status(500).send({
      error: { code: "INTERNAL_ERROR", message: "Une erreur interne est survenue. Veuillez réessayer." },
    });
  });

  // Unique gestionnaire de route inconnue de l'application. Quand l'API sert aussi le frontend
  // (plugins/static-frontend), une URL hors `/api` n'est pas une erreur : c'est une route de
  // l'application web, à qui l'on renvoie `index.html` pour qu'elle l'affiche elle-même.
  app.setNotFoundHandler((request, reply) => {
    if (!request.url.startsWith("/api/") && app.serveSpaFallback) {
      app.serveSpaFallback(reply);
      return;
    }
    reply.status(404).send({ error: { code: "NOT_FOUND", message: "Route introuvable." } });
  });
});
