import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createPerson, createTestApp, loginAs, uniqueSuffix } from "./helpers.js";

describe("Suppression d'un compte", () => {
  let app: FastifyInstance;
  const sfx = uniqueSuffix();

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function createMember(adminCookie: string, label: string) {
    const email = `member-${label}-${uniqueSuffix()}@example.com`;
    const res = await request(app.server)
      .post("/api/users")
      .set("Cookie", adminCookie)
      .set(CSRF_HEADER)
      .send({ email, displayName: `Membre ${label}`, role: "member" });
    expect(res.status).toBe(201);
    return { id: res.body.user.id as string, email, code: res.body.activationCode as string };
  }

  it("supprime un compte membre sans toucher à l'inventaire qu'il a saisi", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const member = await createMember(adminCookie, "supprime");

    // Le membre active son compte, se connecte et saisit un costume et une personne.
    await request(app.server)
      .post("/api/auth/activate")
      .send({ email: member.email, code: member.code, newPassword: "MemberPassw0rd!" });
    const memberCookie = await loginAs(app, member.email, "MemberPassw0rd!");

    const itemRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", memberCookie)
      .set(CSRF_HEADER)
      .send({ name: `Coiffe saisie par le membre ${sfx}`, quantity: 3 });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.item.id as string;

    const personId = await createPerson(app, memberCookie, `Emprunteur du membre ${sfx}`);
    const loanRes = await request(app.server)
      .post(`/api/clothes/${itemId}/loans`)
      .set("Cookie", memberCookie)
      .set(CSRF_HEADER)
      .send({ personId });
    expect(loanRes.status).toBe(201);

    const delRes = await request(app.server)
      .delete(`/api/users/${member.id}`)
      .set("Cookie", adminCookie)
      .set(CSRF_HEADER);
    expect(delRes.status).toBe(200);

    // Le compte a disparu…
    expect(await app.prisma.user.findUnique({ where: { id: member.id } })).toBeNull();

    // …mais le costume, la personne et l'emprunt restent, simplement sans auteur.
    const item = await app.prisma.clothingItem.findUnique({ where: { id: itemId } });
    expect(item).not.toBeNull();
    expect(item!.quantity).toBe(3);
    expect(item!.userId).toBeNull();

    const person = await app.prisma.person.findUnique({ where: { id: personId } });
    expect(person).not.toBeNull();
    expect(person!.userId).toBeNull();

    const loans = await app.prisma.loan.findMany({ where: { clothingItemId: itemId } });
    expect(loans).toHaveLength(1);
    expect(loans[0]!.userId).toBeNull();

    // L'article reste visible dans l'inventaire commun.
    const listRes = await request(app.server).get(`/api/clothes/${itemId}`).set("Cookie", adminCookie).set(CSRF_HEADER);
    expect(listRes.status).toBe(200);
  });

  it("révoque la session du compte supprimé : ses actions ne passent plus", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const member = await createMember(adminCookie, "session");

    await request(app.server)
      .post("/api/auth/activate")
      .send({ email: member.email, code: member.code, newPassword: "MemberPassw0rd!" });
    const memberCookie = await loginAs(app, member.email, "MemberPassw0rd!");

    await request(app.server).delete(`/api/users/${member.id}`).set("Cookie", adminCookie).set(CSRF_HEADER);

    // C'est ce qui arrive aux actions faites hors ligne puis synchronisées après la suppression.
    const afterRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", memberCookie)
      .set(CSRF_HEADER)
      .send({ name: `Saisie post-suppression ${sfx}`, quantity: 1 });
    expect(afterRes.status).toBe(401);
  });

  it("refuse de supprimer son propre compte", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const me = await request(app.server).get("/api/auth/me").set("Cookie", adminCookie).set(CSRF_HEADER);

    const res = await request(app.server)
      .delete(`/api/users/${me.body.user.id}`)
      .set("Cookie", adminCookie)
      .set(CSRF_HEADER);
    expect(res.status).toBe(409);
  });

  it("laisse toujours au moins un administrateur en place", async () => {
    // Un admin peut supprimer les comptes qu'il gère, mais jamais le sien : l'installation ne
    // peut donc pas se retrouver sans administrateur. (Supprimer un autre *admin* est réservé
    // au superadministrateur, voir superadmin.test.ts.)
    const survivor = await createAdminDirectly(app);
    const survivorCookie = await loginAs(app, survivor.email, survivor.password);
    const doomed = await createMember(survivorCookie, "dernier-admin");

    const deleteOther = await request(app.server)
      .delete(`/api/users/${doomed.id}`)
      .set("Cookie", survivorCookie)
      .set(CSRF_HEADER);
    expect(deleteOther.status).toBe(200);

    const deleteSelf = await request(app.server)
      .delete(`/api/users/${survivor.user.id}`)
      .set("Cookie", survivorCookie)
      .set(CSRF_HEADER);
    expect(deleteSelf.status).toBe(409);
    expect(await app.prisma.user.count({ where: { role: "admin" } })).toBeGreaterThan(0);
  });

  it("refuse la suppression à un membre", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const victim = await createMember(adminCookie, "cible");
    const intruder = await createMember(adminCookie, "intrus");

    await request(app.server)
      .post("/api/auth/activate")
      .send({ email: intruder.email, code: intruder.code, newPassword: "MemberPassw0rd!" });
    const intruderCookie = await loginAs(app, intruder.email, "MemberPassw0rd!");

    const res = await request(app.server)
      .delete(`/api/users/${victim.id}`)
      .set("Cookie", intruderCookie)
      .set(CSRF_HEADER);
    expect(res.status).toBe(403);
  });

  it("exige l'en-tête anti-CSRF", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const member = await createMember(adminCookie, "csrf");

    const res = await request(app.server).delete(`/api/users/${member.id}`).set("Cookie", adminCookie);
    expect(res.status).toBe(403);
  });
});
