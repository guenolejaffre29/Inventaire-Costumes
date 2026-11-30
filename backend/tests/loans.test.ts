import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createPerson, createTestApp, loginAs, uniqueSuffix } from "./helpers.js";

describe("Recherche d'emprunts par personne", () => {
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

  async function createItem(name: string, quantity = 1) {
    const res = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name, quantity });
    return res.body.item.id as string;
  }

  const personIds = new Map<string, string>();
  async function personneId(name: string) {
    if (!personIds.has(name)) personIds.set(name, await createPerson(app, cookie, name));
    return personIds.get(name)!;
  }

  async function lend(itemId: string, borrowerName: string) {
    const res = await request(app.server)
      .post(`/api/clothes/${itemId}/loans`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ personId: await personneId(borrowerName) });
    return res.body.item.activeLoans.find((l: { borrowerName: string }) => l.borrowerName === borrowerName).id as string;
  }

  function returnLoan(itemId: string, loanId: string) {
    return request(app.server)
      .post(`/api/clothes/${itemId}/loans/${loanId}/return`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
  }

  it("liste les prêts en cours et passés d'une personne, en cours en premier", async () => {
    const item1 = await createItem("Gilet vert");
    const item2 = await createItem("Coiffe rousse");

    const loan1 = await lend(item1, `Yann Le Gall ${sfx}`);
    await returnLoan(item1, loan1);
    await lend(item2, `Yann Le Gall ${sfx}`);

    const res = await request(app.server)
      .get("/api/loans")
      .query({ search: `Yann Le Gall ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.loans[0].returnedAt).toBeNull();
    expect(res.body.loans[0].clothingItem.id).toBe(item2);
    expect(res.body.loans[1].returnedAt).not.toBeNull();
  });

  it("ne retourne pas les prêts d'une autre personne", async () => {
    const item = await createItem("Ceinture noire");
    await lend(item, `Morgane Le Bris ${sfx}`);

    const res = await request(app.server)
      .get("/api/loans")
      .query({ search: `Yann Le Gall ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);

    expect(res.body.loans.every((l: { borrowerName: string }) => l.borrowerName !== `Morgane Le Bris ${sfx}`)).toBe(true);
  });

  it("suggère des noms d'emprunteurs déjà connus", async () => {
    const res = await request(app.server)
      .get("/api/loans/borrowers")
      .query({ search: `Morgane Le Bris ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);

    expect(res.status).toBe(200);
    expect(res.body.borrowers).toContain(`Morgane Le Bris ${sfx}`);
  });

  it("liste les emprunteurs en cours par ordre alphabétique, avec leur nombre de pièces", async () => {
    const item1 = await createItem("Coiffe alphabétique", 2);
    const item2 = await createItem("Gilet alphabétique");

    await lend(item1, `Zoé Tanguy ${sfx}`);
    await lend(item1, `Anna Kerguen ${sfx}`);
    const rendu = await lend(item2, `Anna Kerguen ${sfx}`);
    await returnLoan(item2, rendu);

    const res = await request(app.server).get("/api/loans/current-borrowers").set("Cookie", cookie).set(CSRF_HEADER);

    expect(res.status).toBe(200);
    const noms = res.body.borrowers.map((b: { name: string }) => b.name);
    expect(noms.indexOf(`Anna Kerguen ${sfx}`)).toBeLessThan(noms.indexOf(`Zoé Tanguy ${sfx}`));

    const anna = res.body.borrowers.find((b: { name: string }) => b.name === `Anna Kerguen ${sfx}`);
    // Le prêt rendu ne doit pas être compté : il ne reste qu'une pièce en cours.
    expect(anna.itemCount).toBe(1);
    expect(anna.since).toBeTruthy();
  });

  it("n'inclut pas une personne ayant tout rendu", async () => {
    const item = await createItem("Ceinture rendue");
    const loanId = await lend(item, `Personne Rendue ${sfx}`);
    await returnLoan(item, loanId);

    const res = await request(app.server).get("/api/loans/current-borrowers").set("Cookie", cookie).set(CSRF_HEADER);

    expect(res.body.borrowers.map((b: { name: string }) => b.name)).not.toContain(`Personne Rendue ${sfx}`);
  });

  it("permet de réemprunter un article après son retour", async () => {
    const item = await createItem("Chapeau paille");
    const alanLoan = await lend(item, `Alan ${sfx}`);
    await returnLoan(item, alanLoan);
    await lend(item, `Erwan ${sfx}`);

    const alanRes = await request(app.server)
      .get("/api/loans")
      .query({ search: `Alan ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(alanRes.body.total).toBe(1);
    expect(alanRes.body.loans[0].returnedAt).not.toBeNull();

    const erwanRes = await request(app.server)
      .get("/api/loans")
      .query({ search: `Erwan ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(erwanRes.body.total).toBe(1);
    expect(erwanRes.body.loans[0].returnedAt).toBeNull();
  });

  it("liste tous les prêts en cours (onglet Prêts) et retire ceux qui sont rendus", async () => {
    const item = await createItem(`Gilet brodé ${sfx}`, 2);
    const loanA = await lend(item, `Soizic ${sfx}`);
    await lend(item, `Tanguy ${sfx}`);

    const before = await request(app.server)
      .get("/api/loans/active")
      .query({ search: `Gilet brodé ${sfx}` })
      .set("Cookie", cookie);
    expect(before.status).toBe(200);
    expect(before.body.loans.map((l: { borrowerName: string }) => l.borrowerName).sort()).toEqual([
      `Soizic ${sfx}`,
      `Tanguy ${sfx}`,
    ]);

    await returnLoan(item, loanA);

    const byPerson = await request(app.server)
      .get("/api/loans/active")
      .query({ search: `Soizic ${sfx}` })
      .set("Cookie", cookie);
    expect(byPerson.body.loans).toHaveLength(0);

    // Le retour fait depuis l'onglet Prêts se voit aussi dans l'historique de la personne.
    const history = await request(app.server)
      .get("/api/loans")
      .query({ personId: await personneId(`Soizic ${sfx}`) })
      .set("Cookie", cookie);
    expect(history.body.loans[0].returnedAt).not.toBeNull();
  });

  it("inscrit les prêts et les retours dans l'historique", async () => {
    const item = await createItem(`Gilet historique ${sfx}`);
    const loanId = await lend(item, `Morgane ${sfx}`);
    await returnLoan(item, loanId);

    const res = await request(app.server).get("/api/activity-log").set("Cookie", cookie);
    const summaries = res.body.entries.map((e: { summary: string }) => e.summary);
    expect(summaries.some((s: string) => s.includes(`a prêté « Gilet historique ${sfx} » à Morgane ${sfx}`))).toBe(true);
    expect(summaries.some((s: string) => s.includes(`retour de « Gilet historique ${sfx} » par Morgane ${sfx}`))).toBe(true);
  });

  it("annule un retour enregistré par erreur, sans changer la date de sortie", async () => {
    const item = await createItem(`Coiffe annulée ${sfx}`);
    const loanId = await lend(item, `Rozenn ${sfx}`);
    await returnLoan(item, loanId);

    const undo = await request(app.server)
      .post(`/api/clothes/${item}/loans/${loanId}/undo-return`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(undo.status).toBe(200);
    expect(undo.body.item.availableQuantity).toBe(0);
    expect(undo.body.item.activeLoans[0].id).toBe(loanId);

    // Déjà en cours : une deuxième annulation est refusée.
    const again = await request(app.server)
      .post(`/api/clothes/${item}/loans/${loanId}/undo-return`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(again.status).toBe(400);
  });

  it("refuse d'annuler un retour si la pièce a déjà été prêtée à quelqu'un d'autre", async () => {
    const item = await createItem(`Tablier repris ${sfx}`);
    const loanId = await lend(item, `Gaël ${sfx}`);
    await returnLoan(item, loanId);
    await lend(item, `Katell ${sfx}`);

    const undo = await request(app.server)
      .post(`/api/clothes/${item}/loans/${loanId}/undo-return`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(undo.status).toBe(400);
  });
});
