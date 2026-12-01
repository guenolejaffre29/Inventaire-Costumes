import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CSRF_HEADER,
  createAdminDirectly,
  createPerson,
  createTestApp,
  createUserDirectly,
  loginAs,
  uniqueSuffix,
} from "./helpers.js";

describe("Mode inventaire", () => {
  let app: FastifyInstance;
  let cookie: string;
  const sfx = uniqueSuffix();

  beforeAll(async () => {
    app = await createTestApp();
    const user = await createAdminDirectly(app);
    cookie = await loginAs(app, user.email, user.password);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createItem(name: string, quantity: number) {
    const res = await request(app.server).post("/api/clothes").set("Cookie", cookie).set(CSRF_HEADER).send({ name, quantity });
    return res.body.item.id as string;
  }

  function saveCount(itemId: string, countedQuantity: number, c = cookie) {
    return request(app.server)
      .put(`/api/inventory-counts/${itemId}`)
      .set("Cookie", c)
      .set(CSRF_HEADER)
      .send({ countedQuantity });
  }

  async function quantityOf(itemId: string) {
    const res = await request(app.server).get(`/api/clothes/${itemId}`).set("Cookie", cookie);
    return res.body.item.quantity as number;
  }

  it("un comptage validé ne modifie pas l'inventaire principal, « Tout finir » l'applique avec les prêts", async () => {
    const gilet = await createItem(`Gilet inventaire ${sfx}`, 5);
    const coiffe = await createItem(`Coiffe inventaire ${sfx}`, 3);
    const personId = await createPerson(app, cookie, `Emprunteur inventaire ${sfx}`);
    await request(app.server).post(`/api/clothes/${gilet}/loans`).set("Cookie", cookie).set(CSRF_HEADER).send({ personId });

    // 1 gilet est prêté : on en voit 2 en rayon → nouveau total 3.
    const saved = await saveCount(gilet, 2);
    expect(saved.status).toBe(200);
    expect(saved.body.count).toMatchObject({ countedQuantity: 2, activeLoansAtCount: 1, newQuantity: 3 });
    expect(await saveCount(coiffe, 3).then((r) => r.status)).toBe(200);

    expect(await quantityOf(gilet)).toBe(5);

    const list = await request(app.server).get("/api/inventory-counts").set("Cookie", cookie);
    const row = list.body.items.find((i: { id: string }) => i.id === gilet);
    expect(row.quantity).toBe(5);
    expect(row.activeLoans).toHaveLength(1);
    expect(row.count.newQuantity).toBe(3);

    // Le nombre actuel suit l'inventaire principal en direct.
    await request(app.server).patch(`/api/clothes/${gilet}`).set("Cookie", cookie).set(CSRF_HEADER).send({ quantity: 6 });
    const relist = await request(app.server).get("/api/inventory-counts").set("Cookie", cookie);
    expect(relist.body.items.find((i: { id: string }) => i.id === gilet).quantity).toBe(6);

    const finish = await request(app.server).post("/api/inventory-counts/finish").set("Cookie", cookie).set(CSRF_HEADER);
    expect(finish.status).toBe(200);
    expect(finish.body.changed).toBeGreaterThanOrEqual(1);
    expect(await quantityOf(gilet)).toBe(3);
    expect(await quantityOf(coiffe)).toBe(3);

    const after = await request(app.server).get("/api/inventory-counts").set("Cookie", cookie);
    expect(after.body.items.every((i: { count: unknown }) => i.count === null)).toBe(true);

    const movements = await request(app.server).get(`/api/clothes/${gilet}/movements`).set("Cookie", cookie);
    expect(movements.body.movements[0]).toMatchObject({ delta: -3, reason: "Inventaire (mode inventaire)" });
  });

  it("un comptage peut être annulé, et « Tout finir » sans comptage est refusé", async () => {
    const item = await createItem(`Tablier inventaire ${sfx}`, 4);
    await saveCount(item, 1);
    const del = await request(app.server).delete(`/api/inventory-counts/${item}`).set("Cookie", cookie).set(CSRF_HEADER);
    expect(del.status).toBe(204);
    const finish = await request(app.server).post("/api/inventory-counts/finish").set("Cookie", cookie).set(CSRF_HEADER);
    expect(finish.status).toBe(400);
    expect(await quantityOf(item)).toBe(4);
  });

  it("refuse un comptage négatif et les comptes en lecture seule", async () => {
    const item = await createItem(`Chupenn inventaire ${sfx}`, 2);
    expect((await saveCount(item, -1)).status).toBe(400);
    const viewer = await createUserDirectly(app, "viewer");
    const viewerCookie = await loginAs(app, viewer.email, viewer.password);
    expect((await saveCount(item, 1, viewerCookie)).status).toBe(403);
  });
});
