import Fastify, { type FastifyInstance } from "fastify";
import dbPlugin from "./plugins/db.js";
import securityPlugin from "./plugins/security.js";
import authGuardPlugin from "./plugins/auth-guard.js";
import staticFrontendPlugin from "./plugins/static-frontend.js";
import errorHandlerPlugin from "./plugins/error-handler.js";
import setupRoutes from "./modules/setup/routes.js";
import authRoutes from "./modules/auth/routes.js";
import usersRoutes from "./modules/users/routes.js";
import categoriesRoutes from "./modules/categories/routes.js";
import locationsRoutes from "./modules/locations/routes.js";
import conditionsRoutes from "./modules/conditions/routes.js";
import clothingRoutes from "./modules/clothing/routes.js";
import inventoryMovementsRoutes from "./modules/inventory-movements/routes.js";
import loansRoutes from "./modules/loans/routes.js";
import peopleRoutes from "./modules/people/routes.js";
import activityLogRoutes from "./modules/activity-log/routes.js";
import dashboardRoutes from "./modules/dashboard/routes.js";
import inventoryCountsRoutes from "./modules/inventory-counts/routes.js";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      transport: process.env.NODE_ENV !== "production" ? { target: "pino-pretty" } : undefined,
      level: process.env.NODE_ENV === "test" ? "silent" : "info",
    },
    trustProxy: true,
  });

  await app.register(errorHandlerPlugin);
  await app.register(securityPlugin);
  await app.register(dbPlugin);
  await app.register(authGuardPlugin);

  app.get("/api/health", async () => ({ status: "ok" }));

  await app.register(setupRoutes, { prefix: "/api/setup" });
  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(usersRoutes, { prefix: "/api/users" });
  await app.register(categoriesRoutes, { prefix: "/api/categories" });
  await app.register(locationsRoutes, { prefix: "/api/locations" });
  await app.register(conditionsRoutes, { prefix: "/api/conditions" });
  await app.register(clothingRoutes, { prefix: "/api/clothes" });
  await app.register(inventoryMovementsRoutes, { prefix: "/api/inventory-movements" });
  await app.register(loansRoutes, { prefix: "/api/loans" });
  await app.register(peopleRoutes, { prefix: "/api/people" });
  await app.register(activityLogRoutes, { prefix: "/api/activity-log" });
  await app.register(dashboardRoutes, { prefix: "/api/dashboard" });
  await app.register(inventoryCountsRoutes, { prefix: "/api/inventory-counts" });

  // En dernier : le gestionnaire « route inconnue » de ce plugin ne doit pas intercepter les routes d'API.
  await app.register(staticFrontendPlugin);

  return app;
}
