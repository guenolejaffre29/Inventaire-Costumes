import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createTestApp, loginAs } from "./helpers.js";

describe("Tableau de bord", () => {
  let app: FastifyInstance;
  let cookie: string;

  beforeAll(async () => {
    app = await createTestApp();
    const user = await createAdminDirectly(app);
    cookie = await loginAs(app, user.email, user.password);

    await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Article tableau de bord", quantity: 5, estimatedValue: 10 });
  });

  afterAll(async () => {
    await app.close();
  });

  it("calcule les statistiques globales", async () => {
    const res = await request(app.server).get("/api/dashboard/statistics").set("Cookie", cookie).set(CSRF_HEADER);
    expect(res.status).toBe(200);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);
    expect(res.body.totalQuantity).toBeGreaterThanOrEqual(5);
  });

  it("renvoie un historique sur 12 mois incluant le mois courant", async () => {
    const res = await request(app.server).get("/api/dashboard/history").set("Cookie", cookie).set(CSRF_HEADER);
    expect(res.status).toBe(200);
    expect(res.body.history).toHaveLength(12);
    const currentMonth = new Date().toISOString().slice(0, 7);
    const lastEntry = res.body.history[res.body.history.length - 1];
    expect(lastEntry.month).toBe(currentMonth);
    expect(lastEntry.itemsAdded).toBeGreaterThanOrEqual(1);
    expect(lastEntry.totalQuantity).toBeGreaterThanOrEqual(5);
  });
});
