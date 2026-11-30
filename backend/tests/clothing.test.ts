import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createPerson, createTestApp, loginAs, uniqueSuffix } from "./helpers.js";

describe("Gestion des vêtements", () => {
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

  it("crée un vêtement avec une référence générée automatiquement", async () => {
    const res = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Gilet ville noir", quantity: 3 });

    expect(res.status).toBe(201);
    expect(res.body.item.reference).toMatch(/^GVN-\d{3}$/);
    expect(res.body.item.quantity).toBe(3);
  });

  it("évite les collisions de référence pour des noms aux mêmes initiales", async () => {
    const first = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Robe laine", quantity: 1 });
    const second = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Robe longue", quantity: 1 });

    expect(first.body.item.reference).not.toBe(second.body.item.reference);
  });

  it("accepte une référence choisie à la création", async () => {
    const res = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Coiffe personnalisée", quantity: 1, reference: `REF-CUSTOM-${sfx}` });

    expect(res.status).toBe(201);
    expect(res.body.item.reference).toBe(`REF-CUSTOM-${sfx}`);
  });

  it("refuse une référence choisie déjà utilisée", async () => {
    const reference = `REF-DOUBLON-${sfx}`;
    const first = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Premier article", quantity: 1, reference });
    expect(first.status).toBe(201);

    const second = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Second article", quantity: 1, reference });
    expect(second.status).toBe(409);
  });

  it("permet de changer la référence d'un vêtement existant", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Article à rebaptiser", quantity: 1 });

    const newReference = `REF-RENOMME-${sfx}`;
    const res = await request(app.server)
      .patch(`/api/clothes/${createRes.body.item.id}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ reference: newReference });

    expect(res.status).toBe(200);
    expect(res.body.item.reference).toBe(newReference);
  });

  it("refuse de changer la référence vers une déjà utilisée par un autre article", async () => {
    const takenReference = `REF-PRIS-${sfx}`;
    await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Article référence prise", quantity: 1, reference: takenReference });

    const other = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Autre article", quantity: 1 });

    const res = await request(app.server)
      .patch(`/api/clothes/${other.body.item.id}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ reference: takenReference });

    expect(res.status).toBe(409);
  });

  it("modifie un vêtement", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Chapeau brodé", quantity: 1 });

    const res = await request(app.server)
      .patch(`/api/clothes/${createRes.body.item.id}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ description: "Bleu" });

    expect(res.status).toBe(200);
    expect(res.body.item.description).toBe("Bleu");
  });

  it("supprime un vêtement", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Tablier couleur", quantity: 1 });

    const del = await request(app.server)
      .delete(`/api/clothes/${createRes.body.item.id}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(del.status).toBe(204);

    const get = await request(app.server)
      .get(`/api/clothes/${createRes.body.item.id}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(get.status).toBe(404);
  });

  it("recherche par nom", async () => {
    await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Veste imperméable rouge unique", quantity: 1 });

    const res = await request(app.server)
      .get("/api/clothes")
      .query({ search: "imperméable" })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items.every((i: { name: string }) => i.name.toLowerCase().includes("imperméable"))).toBe(true);
  });

  it("empêche le stock de devenir négatif", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Ceinture cuir", quantity: 1 });

    const res = await request(app.server)
      .post(`/api/clothes/${createRes.body.item.id}/adjust-quantity`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ delta: -5 });

    expect(res.status).toBe(400);
  });

  it("ajuste le stock et journalise le mouvement", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Bonnet laine", quantity: 2 });
    const itemId = createRes.body.item.id;

    const adjustRes = await request(app.server)
      .post(`/api/clothes/${itemId}/adjust-quantity`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ delta: 3, reason: "Réassort" });

    expect(adjustRes.status).toBe(200);
    expect(adjustRes.body.item.quantity).toBe(5);

    const movementsRes = await request(app.server)
      .get(`/api/clothes/${itemId}/movements`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(movementsRes.body.movements.length).toBe(2); // création (+2) puis ajustement (+3)
  });

  it("gère le prêt et le retour d'un vêtement (emprunteur unique)", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Manteau prêté", quantity: 1 });
    const itemId = createRes.body.item.id;

    const lendRes = await request(app.server)
      .post(`/api/clothes/${itemId}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId: await createPerson(app, cookie, `Camille ${sfx}`) });
    expect(lendRes.status).toBe(201);
    expect(lendRes.body.item.availableQuantity).toBe(0);
    expect(lendRes.body.item.activeLoans).toHaveLength(1);
    expect(lendRes.body.item.activeLoans[0].borrowerName).toBe(`Camille ${sfx}`);
    const loanId = lendRes.body.item.activeLoans[0].id;

    const returnRes = await request(app.server)
      .post(`/api/clothes/${itemId}/loans/${loanId}/return`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(returnRes.body.item.availableQuantity).toBe(1);
    expect(returnRes.body.item.activeLoans).toHaveLength(0);

    const loansRes = await request(app.server)
      .get("/api/loans")
      .query({ search: `Camille ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(loansRes.body.total).toBe(1);
    expect(loansRes.body.loans[0].borrowerName).toBe(`Camille ${sfx}`);
    expect(loansRes.body.loans[0].returnedAt).not.toBeNull();
    expect(loansRes.body.loans[0].clothingItem.id).toBe(itemId);
  });

  it("permet à plusieurs personnes d'emprunter des pièces différentes du même article", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Chapeau en paille", quantity: 3 });
    const itemId = createRes.body.item.id;

    const lendTo = async (borrowerName: string) =>
      request(app.server)
        .post(`/api/clothes/${itemId}/loans`)
        .set("Cookie", cookie)
        .set(CSRF_HEADER)
        .send({ personId: await createPerson(app, cookie, `${borrowerName} ${sfx}`) });

    const first = await lendTo("Alice");
    expect(first.body.item.availableQuantity).toBe(2);
    const second = await lendTo("Bob");
    expect(second.body.item.availableQuantity).toBe(1);
    const third = await lendTo("Carla");
    expect(third.body.item.availableQuantity).toBe(0);
    expect(third.body.item.activeLoans.map((l: { borrowerName: string }) => l.borrowerName).sort()).toEqual(
      [`Alice ${sfx}`, `Bob ${sfx}`, `Carla ${sfx}`].sort(),
    );

    const fourth = await lendTo("Dana");
    expect(fourth.status).toBe(400);

    const aliceLoanId = third.body.item.activeLoans.find((l: { borrowerName: string }) => l.borrowerName === `Alice ${sfx}`).id;
    const afterReturn = await request(app.server)
      .post(`/api/clothes/${itemId}/loans/${aliceLoanId}/return`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(afterReturn.body.item.availableQuantity).toBe(1);
    expect(afterReturn.body.item.activeLoans.map((l: { borrowerName: string }) => l.borrowerName).sort()).toEqual(
      [`Bob ${sfx}`, `Carla ${sfx}`].sort(),
    );
  });

  it("empêche de réduire la quantité en dessous du nombre de pièces empruntées", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Gilet à quantité protégée", quantity: 2 });
    const itemId = createRes.body.item.id;

    await request(app.server)
      .post(`/api/clothes/${itemId}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId: await createPerson(app, cookie, `Emprunteur test ${sfx}`) });

    const patchRes = await request(app.server)
      .patch(`/api/clothes/${itemId}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ quantity: 0 });
    expect(patchRes.status).toBe(400);
  });

  it("filtre par statut (au moins un emprunt en cours vs aucun)", async () => {
    const withLoanRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: `Article filtré emprunté ${sfx}`, quantity: 2 });
    const withoutLoanRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: `Article filtré disponible ${sfx}`, quantity: 2 });

    await request(app.server)
      .post(`/api/clothes/${withLoanRes.body.item.id}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId: await createPerson(app, cookie, `Filtre test ${sfx}`) });

    const lentList = await request(app.server)
      .get("/api/clothes")
      .query({ search: `Article filtré emprunté ${sfx}`, status: "lent" })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(lentList.body.items.map((i: { name: string }) => i.name)).toEqual([`Article filtré emprunté ${sfx}`]);

    const availableList = await request(app.server)
      .get("/api/clothes")
      .query({ search: `Article filtré disponible ${sfx}`, status: "available" })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(availableList.body.items.map((i: { name: string }) => i.name)).toEqual([`Article filtré disponible ${sfx}`]);

    // Partiellement prêté (1 sur 2) : il reste une pièce en rayon, donc il est aussi « disponible ».
    const partial = await request(app.server)
      .get("/api/clothes")
      .query({ search: `Article filtré emprunté ${sfx}`, status: "available" })
      .set("Cookie", cookie);
    expect(partial.body.items).toHaveLength(1);

    // Entièrement prêté : plus aucune pièce en rayon, il sort de la liste « disponible ».
    await request(app.server)
      .post(`/api/clothes/${withLoanRes.body.item.id}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId: await createPerson(app, cookie, `Filtre test bis ${sfx}`) });
    const full = await request(app.server)
      .get("/api/clothes")
      .query({ search: `Article filtré emprunté ${sfx}`, status: "available" })
      .set("Cookie", cookie);
    expect(full.body.items).toHaveLength(0);
  });

  it("exporte les vêtements en CSV", async () => {
    await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Écharpe export CSV", quantity: 2 });

    const res = await request(app.server).get("/api/clothes/export.csv").set("Cookie", cookie).set(CSRF_HEADER);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text).toContain("reference,nom,categorie,etat");
    expect(res.text).not.toContain("taille");
    expect(res.text).toContain("Écharpe export CSV");
  });
});
