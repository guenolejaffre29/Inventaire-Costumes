import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createTestApp, loginAs, uniqueSuffix } from "./helpers.js";

describe("Superadministrateur", () => {
  let app: FastifyInstance;
  let superCookie: string;
  let superId: string;

  beforeAll(async () => {
    app = await createTestApp();

    // La migration promeut le compte le plus ancien ; en test, on crée le superadmin
    // explicitement (l'index partiel garantit qu'il n'y en a qu'un).
    const existing = await app.prisma.user.findFirst({ where: { role: "superadmin" } });
    if (existing) {
      await app.prisma.user.update({ where: { id: existing.id }, data: { role: "admin" } });
    }
    const founder = await createAdminDirectly(app);
    await app.prisma.user.update({ where: { id: founder.user.id }, data: { role: "superadmin" } });
    superId = founder.user.id;
    superCookie = await loginAs(app, founder.email, founder.password);
  });

  afterAll(async () => {
    await app.prisma.user.updateMany({ where: { role: "superadmin" }, data: { role: "admin" } });
    await app.close();
  });

  async function createAccount(cookie: string, role: "admin" | "member") {
    return request(app.server)
      .post("/api/users")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ email: `${role}-${uniqueSuffix()}@example.com`, displayName: `Compte ${role}`, role });
  }

  it("n'autorise qu'un seul superadmin en base", async () => {
    expect(await app.prisma.user.count({ where: { role: "superadmin" } })).toBe(1);
    const other = await createAdminDirectly(app);
    await expect(
      app.prisma.user.update({ where: { id: other.user.id }, data: { role: "superadmin" } }),
    ).rejects.toThrow();
  });

  it("le superadmin peut créer un administrateur, un admin ordinaire ne peut pas", async () => {
    const asSuper = await createAccount(superCookie, "admin");
    expect(asSuper.status).toBe(201);

    const plainAdmin = await createAdminDirectly(app);
    const plainCookie = await loginAs(app, plainAdmin.email, plainAdmin.password);

    const asAdmin = await createAccount(plainCookie, "admin");
    expect(asAdmin.status).toBe(403);

    // …mais il crée bien des membres.
    expect((await createAccount(plainCookie, "member")).status).toBe(201);
  });

  it("un admin ordinaire ne peut ni modifier, ni supprimer, ni réinitialiser un autre admin", async () => {
    const actor = await createAdminDirectly(app);
    const actorCookie = await loginAs(app, actor.email, actor.password);
    const victim = await createAdminDirectly(app);

    const patch = await request(app.server)
      .patch(`/api/users/${victim.user.id}`)
      .set("Cookie", actorCookie)
      .set(CSRF_HEADER)
      .send({ isActive: false });
    expect(patch.status).toBe(403);

    const del = await request(app.server)
      .delete(`/api/users/${victim.user.id}`)
      .set("Cookie", actorCookie)
      .set(CSRF_HEADER);
    expect(del.status).toBe(403);

    const reset = await request(app.server)
      .post(`/api/users/${victim.user.id}/reset-password`)
      .set("Cookie", actorCookie)
      .set(CSRF_HEADER);
    expect(reset.status).toBe(403);
  });

  it("le superadmin peut rendre l'accès à n'importe quel compte via un code de connexion", async () => {
    const target = await createAdminDirectly(app);

    const reset = await request(app.server)
      .post(`/api/users/${target.user.id}/reset-password`)
      .set("Cookie", superCookie)
      .set(CSRF_HEADER);
    expect(reset.status).toBe(200);
    expect(reset.body.activationCode).toBeTypeOf("string");

    // L'ancien mot de passe ne fonctionne plus, le code permet d'en définir un nouveau.
    const oldLogin = await request(app.server)
      .post("/api/auth/login")
      .send({ email: target.email, password: target.password });
    expect(oldLogin.status).toBe(401);

    const activate = await request(app.server)
      .post("/api/auth/activate")
      .send({ email: target.email, code: reset.body.activationCode, newPassword: "NouveauPassw0rd!" });
    expect(activate.status).toBe(200);
  });

  it("le compte superadmin n'est ni supprimable, ni désactivable, ni déclassable", async () => {
    const plainAdmin = await createAdminDirectly(app);
    const plainCookie = await loginAs(app, plainAdmin.email, plainAdmin.password);

    const delByAdmin = await request(app.server)
      .delete(`/api/users/${superId}`)
      .set("Cookie", plainCookie)
      .set(CSRF_HEADER);
    expect(delByAdmin.status).toBe(403);

    const selfDelete = await request(app.server)
      .delete(`/api/users/${superId}`)
      .set("Cookie", superCookie)
      .set(CSRF_HEADER);
    expect(selfDelete.status).toBe(409);

    const demote = await request(app.server)
      .patch(`/api/users/${superId}`)
      .set("Cookie", superCookie)
      .set(CSRF_HEADER)
      .send({ role: "admin" });
    expect(demote.status).toBe(409);

    const deactivate = await request(app.server)
      .patch(`/api/users/${superId}`)
      .set("Cookie", superCookie)
      .set(CSRF_HEADER)
      .send({ isActive: false });
    expect(deactivate.status).toBe(409);

    expect((await app.prisma.user.findUnique({ where: { id: superId } }))!.role).toBe("superadmin");
  });

  it("le rôle superadmin n'est pas attribuable via l'API", async () => {
    const target = await createAdminDirectly(app);
    const res = await request(app.server)
      .patch(`/api/users/${target.user.id}`)
      .set("Cookie", superCookie)
      .set(CSRF_HEADER)
      .send({ role: "superadmin" });
    expect(res.status).toBe(400);
  });

  it("le superadmin garde tous les droits d'un administrateur sur l'inventaire", async () => {
    const res = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", superCookie)
      .set(CSRF_HEADER)
      .send({ name: `Coiffe du superadmin ${uniqueSuffix()}`, quantity: 1 });
    expect(res.status).toBe(201);
  });
});
