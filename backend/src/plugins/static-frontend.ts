import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply } from "fastify";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Sert l'application web depuis le même serveur que l'API, pour les hébergeurs qui ne font
 * tourner qu'un seul service (Railway, Render…). Une seule origine : le cookie de session
 * reste en `SameSite=Lax` sans configuration CORS, et il n'y a pas deux URL à gérer.
 *
 * En développement, c'est le serveur Vite qui sert le frontend et relaie `/api` : ce plugin
 * ne trouve alors aucun dossier `dist` et ne s'active pas.
 *
 * Le déploiement Docker (Caddy devant) n'en a pas besoin non plus, et n'est pas modifié.
 */
export default fp(async (app: FastifyInstance) => {
  // FRONTEND_DIST permet de pointer ailleurs ; par défaut, le `frontend/dist` du dépôt.
  const root = resolve(process.env.FRONTEND_DIST ?? join(__dirname, "..", "..", "..", "frontend", "dist"));

  if (!existsSync(join(root, "index.html"))) {
    app.log.info({ root }, "Frontend non servi par l'API (aucun build trouvé)");
    return;
  }

  await app.register(fastifyStatic, { root, wildcard: false });

  /**
   * Application monopage : /costumes ou /emprunts doivent fonctionner en accès direct et au
   * rechargement. C'est le gestionnaire de route inconnue de plugins/error-handler qui appelle
   * ceci, pour qu'il n'y en ait qu'un seul dans l'application — et il en exclut `/api`, où une
   * route inexistante doit rester un 404 JSON plutôt que du HTML.
   */
  app.decorate("serveSpaFallback", (reply: FastifyReply) => {
    reply.sendFile("index.html");
  });

  app.log.info({ root }, "Frontend servi par l'API");
});
