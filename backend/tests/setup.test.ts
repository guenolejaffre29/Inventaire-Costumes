import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CSRF_HEADER, createTestApp } from "./helpers.js";

/**
 * L'installation ne s'ouvre que sur une base sans aucun compte : ces tests repartent donc
 * d'une base vidée, contrairement aux autres fichiers qui empilent leurs fixtures.
 */
describe("Première configuration", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await app.prisma.activityLog.deleteMany();
    await app.prisma.loan.deleteMany();
    await app.prisma.inventoryMovement.deleteMany();
    await app.prisma.person.deleteMany();
    await app.prisma.clothingItem.deleteMany();
    await app.prisma.condition.deleteMany();
    await app.prisma.location.deleteMany();
    await app.prisma.category.deleteMany();
    await app.prisma.connectionCode.deleteMany();
    await app.prisma.session.deleteMany();
    await app.prisma.loginAttempt.deleteMany();
    await app.prisma.user.deleteMany();
  });

  afterEach(() => {
    // Ne doit jamais fuiter d'un test à l'autre : lu directement dans process.env à chaque
    // requête (voir modules/setup/routes.ts), donc actif tant qu'on ne le retire pas ici.
    delete process.env.SETUP_TOKEN;
  });

  it("annonce une installation vierge et décrit l'inventaire livré", async () => {
    const res = await request(app.server).get("/api/setup/status");
    expect(res.status).toBe(200);
    expect(res.body.needsSetup).toBe(true);
    expect(res.body.requiresToken).toBe(false);
    expect(res.body.seed.summary.clothingItems).toBeGreaterThan(0);
  });

  it("charge l'inventaire livré et crée un compte fondateur superadministrateur", async () => {
    const status = await request(app.server).get("/api/setup/status");
    const expected = status.body.seed.summary;

    const res = await request(app.server)
      .post("/api/setup")
      .set(CSRF_HEADER)
      .send({ email: "fondateur@kevrenn.bzh", displayName: "Fondateur", mode: "seed" });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("superadmin");
    expect(res.body.activationCode).toBeTypeOf("string");

    expect(await app.prisma.clothingItem.count()).toBe(expected.clothingItems);
    expect(await app.prisma.category.count()).toBe(expected.categories);
    expect(await app.prisma.person.count()).toBe(expected.people);
    expect(await app.prisma.loan.count({ where: { returnedAt: null } })).toBe(expected.openLoans);

    // L'inventaire importé est attribué au compte fondateur, pas laissé sans auteur.
    expect(await app.prisma.clothingItem.count({ where: { userId: null } })).toBe(0);

    // L'arborescence des catégories est bien reconstituée.
    expect(await app.prisma.category.count({ where: { parentId: { not: null } } })).toBeGreaterThan(0);

    // Le compte doit encore être activé avec le code : aucun mot de passe ne fonctionne.
    const login = await request(app.server)
      .post("/api/auth/login")
      .send({ email: "fondateur@kevrenn.bzh", password: "NimporteQuoi123!" });
    expect(login.status).toBe(401);
  });

  it("démarre un inventaire vierge avec seulement les taxonomies par défaut", async () => {
    const res = await request(app.server)
      .post("/api/setup")
      .set(CSRF_HEADER)
      .send({ email: "autre@asso.bzh", displayName: "Autre Asso", mode: "empty" });

    expect(res.status).toBe(201);
    expect(await app.prisma.clothingItem.count()).toBe(0);
    expect(await app.prisma.person.count()).toBe(0);
    expect(await app.prisma.category.count()).toBeGreaterThan(0);
    expect(await app.prisma.condition.count()).toBeGreaterThan(0);
  });

  it("se ferme définitivement une fois l'installation faite", async () => {
    const first = await request(app.server)
      .post("/api/setup")
      .set(CSRF_HEADER)
      .send({ email: "premier@asso.bzh", displayName: "Premier", mode: "empty" });
    expect(first.status).toBe(201);

    const status = await request(app.server).get("/api/setup/status");
    expect(status.body.needsSetup).toBe(false);

    // Sans cette fermeture, n'importe qui pourrait s'octroyer un compte superadministrateur.
    const second = await request(app.server)
      .post("/api/setup")
      .set(CSRF_HEADER)
      .send({ email: "pirate@ailleurs.net", displayName: "Pirate", mode: "empty" });
    expect(second.status).toBe(409);
    expect(await app.prisma.user.count()).toBe(1);
  });

  it("refuse une requête sans en-tête anti-CSRF", async () => {
    const res = await request(app.server)
      .post("/api/setup")
      .send({ email: "sans-entete@asso.bzh", displayName: "Sans en-tête", mode: "empty" });
    expect(res.status).toBe(403);
    expect(await app.prisma.user.count()).toBe(0);
  });

  it("refuse un email invalide", async () => {
    const res = await request(app.server)
      .post("/api/setup")
      .set(CSRF_HEADER)
      .send({ email: "pas-un-email", displayName: "Test", mode: "empty" });
    expect(res.status).toBe(400);
    expect(await app.prisma.user.count()).toBe(0);
  });

  describe("verrou optionnel (SETUP_TOKEN)", () => {
    it("annonce qu'un code est requis, sans jamais le révéler", async () => {
      process.env.SETUP_TOKEN = "code-secret-du-fondateur";
      const res = await request(app.server).get("/api/setup/status");
      expect(res.body.requiresToken).toBe(true);
      expect(JSON.stringify(res.body)).not.toContain("code-secret-du-fondateur");
    });

    it("refuse la configuration sans code, ou avec un code incorrect", async () => {
      process.env.SETUP_TOKEN = "code-secret-du-fondateur";

      const sansCode = await request(app.server)
        .post("/api/setup")
        .set(CSRF_HEADER)
        .send({ email: "sans-code@asso.bzh", displayName: "Sans code", mode: "empty" });
      expect(sansCode.status).toBe(403);

      const mauvaisCode = await request(app.server)
        .post("/api/setup")
        .set(CSRF_HEADER)
        .send({ email: "mauvais-code@asso.bzh", displayName: "Mauvais code", mode: "empty", token: "devine" });
      expect(mauvaisCode.status).toBe(403);

      expect(await app.prisma.user.count()).toBe(0);
    });

    it("accepte la configuration avec le bon code", async () => {
      process.env.SETUP_TOKEN = "code-secret-du-fondateur";

      const res = await request(app.server)
        .post("/api/setup")
        .set(CSRF_HEADER)
        .send({
          email: "avec-le-bon-code@asso.bzh",
          displayName: "Avec le bon code",
          mode: "empty",
          token: "code-secret-du-fondateur",
        });
      expect(res.status).toBe(201);
    });
  });
});
