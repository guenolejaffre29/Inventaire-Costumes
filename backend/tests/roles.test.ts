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

/**
 * editor (« modificateur ») et viewer (« lecteur ») sont apparus suite à un retour client :
 * un sous-ensemble de member qui opère au jour le jour sur l'inventaire sans toucher à sa
 * structure (catégories/emplacements/états) ni aux comptes, et un rôle strictement lecture
 * seule. Voir plugins/auth-guard.ts (canWriteInventory / canManageTaxonomy).
 */
describe("Rôles editor et viewer", () => {
  let app: FastifyInstance;
  let adminCookie: string;
  let editorCookie: string;
  let viewerCookie: string;
  const sfx = uniqueSuffix();

  beforeAll(async () => {
    app = await createTestApp();
    const admin = await createAdminDirectly(app);
    adminCookie = await loginAs(app, admin.email, admin.password);
    const editor = await createUserDirectly(app, "editor");
    editorCookie = await loginAs(app, editor.email, editor.password);
    const viewer = await createUserDirectly(app, "viewer");
    viewerCookie = await loginAs(app, viewer.email, viewer.password);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createItemAs(cookie: string, name: string, extra: Record<string, unknown> = {}) {
    return request(app.server).post("/api/clothes").set("Cookie", cookie).set(CSRF_HEADER).send({
      name,
      quantity: 2,
      ...extra,
    });
  }

  describe("editor (modificateur)", () => {
    it("peut créer une pièce, puis modifier n'importe lequel de ses champs", async () => {
      const created = await createItemAs(editorCookie, `Gilet editor ${sfx}`, { description: "Bleu" });
      expect(created.status).toBe(201);
      const itemId = created.body.item.id;

      const res = await request(app.server)
        .patch(`/api/clothes/${itemId}`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ name: `Gilet renommé ${sfx}`, description: "Vert", quantity: 5, reference: `EDIT-REF-${sfx}` });
      expect(res.status).toBe(200);
      expect(res.body.item.name).toBe(`Gilet renommé ${sfx}`);
      expect(res.body.item.description).toBe("Vert");
      expect(res.body.item.reference).toBe(`EDIT-REF-${sfx}`);
    });

    it("peut ajuster le stock, prêter et rendre une pièce", async () => {
      const created = await createItemAs(editorCookie, `Écharpe editor ${sfx}`);
      const itemId = created.body.item.id;

      const adjust = await request(app.server)
        .post(`/api/clothes/${itemId}/adjust-quantity`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ delta: 1 });
      expect(adjust.status).toBe(200);

      const personId = await createPerson(app, editorCookie, `Emprunteur editor ${sfx}`);
      const lend = await request(app.server)
        .post(`/api/clothes/${itemId}/loans`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ personId });
      expect(lend.status).toBe(201);
      const loanId = lend.body.item.activeLoans[0].id;

      const ret = await request(app.server)
        .post(`/api/clothes/${itemId}/loans/${loanId}/return`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER);
      expect(ret.status).toBe(200);
    });

    it("peut créer, modifier et supprimer une personne", async () => {
      const create = await request(app.server)
        .post("/api/people")
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ name: `Personne editor ${sfx}`, group: "autres" });
      expect(create.status).toBe(201);
      const personId = create.body.person.id;

      const update = await request(app.server)
        .patch(`/api/people/${personId}`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ name: `Personne renommée ${sfx}`, group: "autres" });
      expect(update.status).toBe(200);

      const del = await request(app.server)
        .delete(`/api/people/${personId}`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER);
      expect(del.status).toBe(204);
    });

    it("peut supprimer une pièce", async () => {
      const created = await createItemAs(editorCookie, `À supprimer editor ${sfx}`);
      const del = await request(app.server)
        .delete(`/api/clothes/${created.body.item.id}`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER);
      expect(del.status).toBe(204);
    });

    it("ne peut pas créer, modifier, supprimer ou réordonner une catégorie", async () => {
      const create = await request(app.server)
        .post("/api/categories")
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ name: `Catégorie editor ${sfx}` });
      expect(create.status).toBe(403);

      // Une catégorie existante (créée par l'admin) pour tester modification/suppression/tri.
      const asAdmin = await request(app.server)
        .post("/api/categories")
        .set("Cookie", adminCookie)
        .set(CSRF_HEADER)
        .send({ name: `Catégorie admin ${sfx}` });
      const categoryId = asAdmin.body.category.id;

      const patch = await request(app.server)
        .patch(`/api/categories/${categoryId}`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ name: "Renommée" });
      expect(patch.status).toBe(403);

      const reorder = await request(app.server)
        .post("/api/categories/reorder")
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ orderedIds: [categoryId] });
      expect(reorder.status).toBe(403);

      const del = await request(app.server)
        .delete(`/api/categories/${categoryId}`)
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER);
      expect(del.status).toBe(403);
    });

    it("ne peut pas créer d'emplacement ni d'état", async () => {
      const location = await request(app.server)
        .post("/api/locations")
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ name: `Emplacement editor ${sfx}` });
      expect(location.status).toBe(403);

      const condition = await request(app.server)
        .post("/api/conditions")
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ name: `État editor ${sfx}` });
      expect(condition.status).toBe(403);
    });

    it("ne peut pas gérer les comptes", async () => {
      const res = await request(app.server)
        .post("/api/users")
        .set("Cookie", editorCookie)
        .set(CSRF_HEADER)
        .send({ email: `nouveau-${sfx}@example.com`, displayName: "Nouveau", role: "member" });
      expect(res.status).toBe(403);
    });

    it("peut quand même lire les catégories, emplacements et états", async () => {
      expect((await request(app.server).get("/api/categories").set("Cookie", editorCookie).set(CSRF_HEADER)).status).toBe(200);
      expect((await request(app.server).get("/api/locations").set("Cookie", editorCookie).set(CSRF_HEADER)).status).toBe(200);
      expect((await request(app.server).get("/api/conditions").set("Cookie", editorCookie).set(CSRF_HEADER)).status).toBe(200);
    });
  });

  describe("viewer (lecteur)", () => {
    it("peut tout consulter", async () => {
      const endpoints = [
        "/api/clothes",
        "/api/people",
        "/api/loans/current-borrowers",
        "/api/categories",
        "/api/categories/values",
        "/api/locations",
        "/api/conditions",
        "/api/activity-log",
        "/api/dashboard/statistics",
      ];
      for (const path of endpoints) {
        const res = await request(app.server).get(path).set("Cookie", viewerCookie).set(CSRF_HEADER);
        expect(res.status, `${path} -> ${res.status}`).toBe(200);
      }
    });

    it("ne peut ni créer, ni modifier, ni supprimer une pièce", async () => {
      const create = await createItemAs(viewerCookie, `Pièce viewer ${sfx}`);
      expect(create.status).toBe(403);

      // Pièce créée par un admin, pour tester le reste des refus.
      const asAdmin = await createItemAs(adminCookie, `Pièce pour viewer ${sfx}`);
      const itemId = asAdmin.body.item.id;

      const patch = await request(app.server)
        .patch(`/api/clothes/${itemId}`)
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ description: "Rouge" });
      expect(patch.status).toBe(403);

      const adjust = await request(app.server)
        .post(`/api/clothes/${itemId}/adjust-quantity`)
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ delta: 1 });
      expect(adjust.status).toBe(403);

      const personId = await createPerson(app, adminCookie, `Pour viewer ${sfx}`);
      const lend = await request(app.server)
        .post(`/api/clothes/${itemId}/loans`)
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ personId });
      expect(lend.status).toBe(403);

      const del = await request(app.server)
        .delete(`/api/clothes/${itemId}`)
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER);
      expect(del.status).toBe(403);
    });

    it("ne peut ni créer, ni modifier, ni supprimer une personne", async () => {
      const create = await request(app.server)
        .post("/api/people")
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ name: `Personne viewer ${sfx}`, group: "autres" });
      expect(create.status).toBe(403);
    });

    it("ne peut rien modifier sur les catégories, emplacements ou états", async () => {
      const category = await request(app.server)
        .post("/api/categories")
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ name: `Catégorie viewer ${sfx}` });
      expect(category.status).toBe(403);

      const location = await request(app.server)
        .post("/api/locations")
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ name: `Emplacement viewer ${sfx}` });
      expect(location.status).toBe(403);

      const condition = await request(app.server)
        .post("/api/conditions")
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ name: `État viewer ${sfx}` });
      expect(condition.status).toBe(403);
    });

    it("ne peut pas gérer les comptes", async () => {
      const res = await request(app.server)
        .post("/api/users")
        .set("Cookie", viewerCookie)
        .set(CSRF_HEADER)
        .send({ email: `nouveau-viewer-${sfx}@example.com`, displayName: "Nouveau", role: "member" });
      expect(res.status).toBe(403);
    });
  });

  describe("changement de rôle d'un compte existant", () => {
    it("un admin peut faire passer un membre modificateur puis lecteur", async () => {
      const member = await createUserDirectly(app, "member");

      const toEditor = await request(app.server)
        .patch(`/api/users/${member.user.id}`)
        .set("Cookie", adminCookie)
        .set(CSRF_HEADER)
        .send({ role: "editor" });
      expect(toEditor.status).toBe(200);
      expect(toEditor.body.user.role).toBe("editor");

      const toViewer = await request(app.server)
        .patch(`/api/users/${member.user.id}`)
        .set("Cookie", adminCookie)
        .set(CSRF_HEADER)
        .send({ role: "viewer" });
      expect(toViewer.status).toBe(200);
      expect(toViewer.body.user.role).toBe("viewer");
    });

    it("un admin ordinaire ne peut pas promouvoir quelqu'un administrateur", async () => {
      const member = await createUserDirectly(app, "member");

      const res = await request(app.server)
        .patch(`/api/users/${member.user.id}`)
        .set("Cookie", adminCookie)
        .set(CSRF_HEADER)
        .send({ role: "admin" });
      expect(res.status).toBe(403);
    });
  });

  describe("création des comptes editor/viewer par un admin", () => {
    it("un admin peut créer un compte editor et un compte viewer", async () => {
      const editorRes = await request(app.server)
        .post("/api/users")
        .set("Cookie", adminCookie)
        .set(CSRF_HEADER)
        .send({ email: `nouvel-editor-${sfx}@example.com`, displayName: "Nouvel Editor", role: "editor" });
      expect(editorRes.status).toBe(201);
      expect(editorRes.body.user.role).toBe("editor");

      const viewerRes = await request(app.server)
        .post("/api/users")
        .set("Cookie", adminCookie)
        .set(CSRF_HEADER)
        .send({ email: `nouvel-viewer-${sfx}@example.com`, displayName: "Nouvel Viewer", role: "viewer" });
      expect(viewerRes.status).toBe(201);
      expect(viewerRes.body.user.role).toBe("viewer");
    });
  });
});
