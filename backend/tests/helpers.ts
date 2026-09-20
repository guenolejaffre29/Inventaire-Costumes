import type { FastifyInstance } from "fastify";
import request, { type Response } from "supertest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";
import { hashSecret } from "../src/lib/password.js";
import { seedDefaultsForUser } from "../src/lib/defaults.js";

export async function createTestApp(): Promise<FastifyInstance> {
  // Garde-fou : les tests créent et suppriment des données en masse. S'ils tournaient sur
  // la base de développement (DATABASE_URL de .env), leurs fixtures s'y ajouteraient
  // définitivement. tests/global-setup.ts pose ce marqueur sur une base jetable.
  if (process.env.INVENTORY_TEST_DB !== "1") {
    throw new Error(
      "Base de test non isolée : lancez les tests via `npm test` (tests/global-setup.ts démarre une base jetable).",
    );
  }
  const app = await buildApp();
  await app.ready();
  return app;
}

/** Insère directement un administrateur en base, comme le ferait le script de seed / une création manuelle. */
export async function createAdminDirectly(app: FastifyInstance, password = "InitialPassw0rd!") {
  return createUserDirectly(app, "admin", password);
}

/** Insère directement un compte d'un rôle donné, comme le ferait un admin depuis Paramètres. */
export async function createUserDirectly(
  app: FastifyInstance,
  role: "admin" | "member" | "editor" | "viewer",
  password = "InitialPassw0rd!",
) {
  const email = `${role}-${randomUUID()}@example.com`;
  const user = await app.prisma.user.create({
    data: {
      email,
      displayName: `${role[0]!.toUpperCase()}${role.slice(1)} Test`,
      role,
      passwordHash: await hashSecret(password),
      activatedAt: new Date(),
    },
  });
  await seedDefaultsForUser(app.prisma, user.id);
  return { user, email, password };
}

export function extractCookie(response: Response, name: string): string {
  const setCookieHeader = response.headers["set-cookie"];
  const cookies: string[] = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const match = cookies.find((c) => c.startsWith(`${name}=`));
  if (!match) throw new Error(`Cookie ${name} introuvable dans la réponse.`);
  return match.split(";")[0]!;
}

export const CSRF_HEADER = { "x-requested-with": "inventory-app" };

/** Suffixe unique par fichier de test : l'inventaire étant commun, deux fichiers ne peuvent
 * plus réutiliser le même nom de personne (contrainte d'unicité sur toute l'installation). */
export function uniqueSuffix(): string {
  return randomUUID().slice(0, 6);
}

/** Les prêts référencent une fiche personne : les tests en créent une à la volée. */
export async function createPerson(
  app: FastifyInstance,
  cookie: string,
  name: string,
  group: "danseurs" | "sonneurs" | "autres" = "autres",
): Promise<string> {
  const res = await request(app.server)
    .post("/api/people")
    .set("Cookie", cookie)
    .set(CSRF_HEADER)
    .send({ name, group, ageGroup: group === "autres" ? null : "adultes" });
  if (res.status !== 201) throw new Error(`Création de personne échouée (${res.status}) : ${JSON.stringify(res.body)}`);
  return res.body.person.id as string;
}

export async function loginAs(app: FastifyInstance, email: string, password: string): Promise<string> {
  const res = await request(app.server).post("/api/auth/login").send({ email, password });
  return extractCookie(res, "session_id");
}
