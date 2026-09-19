import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./helpers.js";

describe("Comportement HTTP général", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  /**
   * Quand l'API sert aussi le frontend (déploiement en un seul service), toute URL inconnue
   * renvoie `index.html`. Cette règle ne doit jamais déborder sur `/api` : une route d'API
   * inexistante doit rester un 404 JSON, sinon le client recevrait du HTML et l'erreur
   * passerait pour une réponse valide.
   */
  it("répond 404 en JSON sur une route d'API inconnue", async () => {
    const res = await request(app.server).get("/api/route-qui-nexiste-pas");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("expose un point de santé pour l'hébergeur", async () => {
    const res = await request(app.server).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});
