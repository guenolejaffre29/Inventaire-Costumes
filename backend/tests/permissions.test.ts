import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createPerson, createTestApp, loginAs, uniqueSuffix } from "./helpers.js";

describe("Permissions et isolation multi-utilisateurs", () => {
  let app: FastifyInstance;
  const sfx = uniqueSuffix();

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("un admin peut créer un compte membre avec un code d'activation", async () => {
    const admin = await createAdminDirectly(app);
    const cookie = await loginAs(app, admin.email, admin.password);

    const res = await request(app.server)
      .post("/api/users")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ email: `member-${Date.now()}@example.com`, displayName: "Membre Test", role: "member" });

    expect(res.status).toBe(201);
    expect(res.body.activationCode).toBeTypeOf("string");
    expect(res.body.user.isActivated).toBe(false);
  });

  it("un compte non activé ne peut pas se connecter, puis le devient via le code d'activation", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);

    const email = `member-${Date.now()}@example.com`;
    const createRes = await request(app.server)
      .post("/api/users")
      .set("Cookie", adminCookie)
      .set(CSRF_HEADER)
      .send({ email, displayName: "Membre Test", role: "member" });

    const loginBeforeActivation = await request(app.server)
      .post("/api/auth/login")
      .send({ email, password: "peu importe" });
    expect(loginBeforeActivation.status).toBe(401);

    const activateRes = await request(app.server)
      .post("/api/auth/activate")
      .send({ email, code: createRes.body.activationCode, newPassword: "NouveauPassw0rd!" });
    expect(activateRes.status).toBe(200);

    const memberCookie = await loginAs(app, email, "NouveauPassw0rd!");
    const res = await request(app.server).get("/api/users").set("Cookie", memberCookie).set(CSRF_HEADER);
    expect(res.status).toBe(403);
  });

  it("l'inventaire est commun : un membre voit et modifie les costumes créés par l'admin", async () => {
    const admin = await createAdminDirectly(app);
    const membre = await createAdminDirectly(app);
    const cookieAdmin = await loginAs(app, admin.email, admin.password);
    const cookieMembre = await loginAs(app, membre.email, membre.password);

    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookieAdmin)
      .set(CSRF_HEADER)
      .send({ name: "Pull partagé", quantity: 1 });
    expect(createRes.status).toBe(201);
    const itemId = createRes.body.item.id;

    // C'est le scénario qui échouait auparavant : un second compte ne voyait aucun costume.
    const getAsMembre = await request(app.server)
      .get(`/api/clothes/${itemId}`)
      .set("Cookie", cookieMembre)
      .set(CSRF_HEADER);
    expect(getAsMembre.status).toBe(200);

    const patchAsMembre = await request(app.server)
      .patch(`/api/clothes/${itemId}`)
      .set("Cookie", cookieMembre)
      .set(CSRF_HEADER)
      .send({ description: "Bleu" });
    expect(patchAsMembre.status).toBe(200);

    const listAsMembre = await request(app.server).get("/api/clothes").set("Cookie", cookieMembre).set(CSRF_HEADER);
    expect(listAsMembre.body.items.some((i: { id: string }) => i.id === itemId)).toBe(true);
  });

  it("les catégories, personnes et emprunts sont communs à tous les comptes", async () => {
    const admin = await createAdminDirectly(app);
    const membre = await createAdminDirectly(app);
    const cookieAdmin = await loginAs(app, admin.email, admin.password);
    const cookieMembre = await loginAs(app, membre.email, membre.password);

    const catRes = await request(app.server)
      .post("/api/categories")
      .set("Cookie", cookieAdmin)
      .set(CSRF_HEADER)
      .send({ name: `Catégorie commune ${sfx}` });
    const categoryId = catRes.body.category.id;

    const listeCat = await request(app.server).get("/api/categories").set("Cookie", cookieMembre).set(CSRF_HEADER);
    expect(listeCat.body.categories.some((c: { id: string }) => c.id === categoryId)).toBe(true);

    const personneId = await createPerson(app, cookieAdmin, `Personne commune ${sfx}`);
    const listePersonnes = await request(app.server).get("/api/people").set("Cookie", cookieMembre).set(CSRF_HEADER);
    expect(listePersonnes.body.people.some((p: { id: string }) => p.id === personneId)).toBe(true);

    const item = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookieAdmin)
      .set(CSRF_HEADER)
      .send({ name: "Gilet commun", quantity: 1 });
    await request(app.server)
      .post(`/api/clothes/${item.body.item.id}/loans`)
      .set("Cookie", cookieMembre)
      .set(CSRF_HEADER)
      .send({ personId: personneId });

    const emprunts = await request(app.server)
      .get("/api/loans/current-borrowers")
      .set("Cookie", cookieAdmin)
      .set(CSRF_HEADER);
    expect(emprunts.body.borrowers.some((b: { id: string }) => b.id === personneId)).toBe(true);
  });
});
