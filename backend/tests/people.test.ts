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

describe("Référentiel des personnes", () => {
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

  const post = (body: unknown) =>
    request(app.server).post("/api/people").set("Cookie", cookie).set(CSRF_HEADER).send(body);

  it("crée une personne avec son groupe et sa tranche d'âge", async () => {
    const res = await post({ name: `Nolwenn Danse ${sfx}`, group: "danseurs", ageGroup: "ados" });

    expect(res.status).toBe(201);
    expect(res.body.person).toMatchObject({ name: `Nolwenn Danse ${sfx}`, group: "danseurs", ageGroup: "ados" });
    expect(res.body.person.activeLoanCount).toBe(0);
  });

  it("exige une tranche d'âge pour les danseurs et les sonneurs", async () => {
    expect((await post({ name: `Sans âge ${sfx}`, group: "danseurs" })).status).toBe(400);
    expect((await post({ name: `Sans âge bis ${sfx}`, group: "sonneurs", ageGroup: null })).status).toBe(400);
  });

  it("refuse une tranche d'âge pour le groupe « autres »", async () => {
    expect((await post({ name: `Autre avec âge ${sfx}`, group: "autres", ageGroup: "adultes" })).status).toBe(400);
  });

  it("refuse un doublon, quelle que soit la casse", async () => {
    await post({ name: `Gwenole Sonne ${sfx}`, group: "sonneurs", ageGroup: "adultes" });
    const res = await post({ name: `gwenole sonne ${sfx}`, group: "autres" });

    expect(res.status).toBe(409);
  });

  it("liste les personnes par ordre alphabétique", async () => {
    const res = await request(app.server).get("/api/people").set("Cookie", cookie).set(CSRF_HEADER);

    expect(res.status).toBe(200);
    const noms = res.body.people.map((p: { name: string }) => p.name);
    expect([...noms]).toEqual([...noms].sort((a: string, b: string) => a.localeCompare(b)));
  });

  it("renomme une personne sans toucher à ses emprunts", async () => {
    const personId = await createPerson(app, cookie, `Nom Initial ${sfx}`);
    const item = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Gilet renommage", quantity: 1 });

    await request(app.server)
      .post(`/api/clothes/${item.body.item.id}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId });

    const patch = await request(app.server)
      .patch(`/api/people/${personId}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: `Nom Corrigé ${sfx}`, group: "danseurs", ageGroup: "adultes" });
    expect(patch.status).toBe(200);

    // Le prêt suit la fiche : le nom corrigé apparaît partout, sans ressaisie.
    const loans = await request(app.server)
      .get("/api/loans")
      .query({ search: `Nom Corrigé ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(loans.body.total).toBe(1);
  });

  it("refuse de supprimer une personne qui a un emprunt en cours", async () => {
    const personId = await createPerson(app, cookie, `Emprunt En Cours ${sfx}`);
    const item = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Coiffe protégée", quantity: 1 });

    await request(app.server)
      .post(`/api/clothes/${item.body.item.id}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId });

    const res = await request(app.server)
      .delete(`/api/people/${personId}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(res.status).toBe(409);
  });

  it("supprime une personne dont tous les emprunts sont rendus", async () => {
    const personId = await createPerson(app, cookie, `Tout Rendu ${sfx}`);
    const item = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Gilet rendu", quantity: 1 });
    const itemId = item.body.item.id;

    const lend = await request(app.server)
      .post(`/api/clothes/${itemId}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId });
    const loanId = lend.body.item.activeLoans[0].id;

    await request(app.server)
      .post(`/api/clothes/${itemId}/loans/${loanId}/return`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);

    const res = await request(app.server)
      .delete(`/api/people/${personId}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(res.status).toBe(204);

    // La pièce reste disponible : seul l'historique de prêt est parti avec la fiche.
    const item2 = await request(app.server).get(`/api/clothes/${itemId}`).set("Cookie", cookie).set(CSRF_HEADER);
    expect(item2.body.item.availableQuantity).toBe(1);
  });

  it("cible une personne précise par son identifiant, sans confusion de noms proches", async () => {
    const yannId = await createPerson(app, cookie, `Yann ${sfx}`);
    const yannLeGallId = await createPerson(app, cookie, `Yann ${sfx} Le Gall`);
    const item = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Chapeau homonymes", quantity: 2 });

    for (const personId of [yannId, yannLeGallId]) {
      await request(app.server)
        .post(`/api/clothes/${item.body.item.id}/loans`)
        .set("Cookie", cookie)
        .set(CSRF_HEADER)
        .send({ personId });
    }

    // La recherche textuelle « Yann » ramène les deux...
    const parTexte = await request(app.server)
      .get("/api/loans")
      .query({ search: `Yann ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(parTexte.body.total).toBe(2);

    // ...alors que l'identifiant ne ramène que la bonne personne.
    const parId = await request(app.server)
      .get("/api/loans")
      .query({ personId: yannId })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(parId.body.total).toBe(1);
    expect(parId.body.loans[0].borrowerName).toBe(`Yann ${sfx}`);
  });

  it("supprime une personne sans emprunt", async () => {
    const personId = await createPerson(app, cookie, `Jamais Emprunté ${sfx}`);

    const res = await request(app.server)
      .delete(`/api/people/${personId}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(res.status).toBe(204);
  });

  it("refuse de prêter à une personne inexistante", async () => {
    const item = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: "Gilet sans emprunteur", quantity: 1 });

    const res = await request(app.server)
      .post(`/api/clothes/${item.body.item.id}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId: "00000000-0000-0000-0000-000000000000" });

    expect(res.status).toBe(404);
  });

  it("coche et décoche le chèque de caution, non fourni par défaut", async () => {
    const personId = await createPerson(app, cookie, `Caution ${sfx}`);
    const caution = (depositCheck: unknown) =>
      request(app.server)
        .patch(`/api/people/${personId}/caution`)
        .set("Cookie", cookie)
        .set(CSRF_HEADER)
        .send({ depositCheck });

    const list = await request(app.server).get("/api/people").set("Cookie", cookie).set(CSRF_HEADER);
    expect(list.body.people.find((p: { id: string }) => p.id === personId).depositCheck).toBe(false);

    const checked = await caution(true);
    expect(checked.status).toBe(200);
    expect(checked.body.person).toMatchObject({ id: personId, depositCheck: true });

    expect((await caution(false)).body.person.depositCheck).toBe(false);
    expect((await caution("oui")).status).toBe(400);
  });

  it("garde le chèque de caution quand on renomme la personne", async () => {
    const personId = await createPerson(app, cookie, `Caution Renommée ${sfx}`);
    await request(app.server)
      .patch(`/api/people/${personId}/caution`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ depositCheck: true });

    const res = await request(app.server)
      .patch(`/api/people/${personId}`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: `Caution Nouveau Nom ${sfx}`, group: "autres" });

    expect(res.body.person.depositCheck).toBe(true);
  });

  it("refuse au lecteur de modifier le chèque de caution", async () => {
    const personId = await createPerson(app, cookie, `Caution Lecteur ${sfx}`);
    const viewer = await createUserDirectly(app, "viewer");
    const viewerCookie = await loginAs(app, viewer.email, viewer.password);

    const res = await request(app.server)
      .patch(`/api/people/${personId}/caution`)
      .set("Cookie", viewerCookie)
      .set(CSRF_HEADER)
      .send({ depositCheck: true });

    expect(res.status).toBe(403);
  });

  it("renvoie 404 pour le chèque de caution d'une personne inexistante", async () => {
    const res = await request(app.server)
      .patch("/api/people/00000000-0000-0000-0000-000000000000/caution")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ depositCheck: true });

    expect(res.status).toBe(404);
  });
});
