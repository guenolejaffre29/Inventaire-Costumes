import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createTestApp, loginAs } from "./helpers.js";

describe("Codes de connexion (activation / réinitialisation)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function createMember(adminCookie: string) {
    const email = `member-${Date.now()}-${Math.random()}@example.com`;
    const res = await request(app.server)
      .post("/api/users")
      .set("Cookie", adminCookie)
      .set(CSRF_HEADER)
      .send({ email, displayName: "Membre Test", role: "member" });
    return { email, activationCode: res.body.activationCode as string };
  }

  it("rejette un code d'activation incorrect", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const { email } = await createMember(adminCookie);

    const res = await request(app.server)
      .post("/api/auth/activate")
      .send({ email, code: "ce-nest-pas-le-bon-code", newPassword: "MotDePasse123!" });
    expect(res.status).toBe(401);
  });

  it("un code d'activation ne peut être utilisé qu'une seule fois", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const { email, activationCode } = await createMember(adminCookie);

    const first = await request(app.server)
      .post("/api/auth/activate")
      .send({ email, code: activationCode, newPassword: "MotDePasse123!" });
    expect(first.status).toBe(200);

    const second = await request(app.server)
      .post("/api/auth/activate")
      .send({ email, code: activationCode, newPassword: "AutreMotDePasse123!" });
    expect(second.status).toBe(401);
  });

  it("réinitialise le mot de passe via un nouveau code et invalide l'ancien mot de passe", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const { email, activationCode } = await createMember(adminCookie);

    await request(app.server)
      .post("/api/auth/activate")
      .send({ email, code: activationCode, newPassword: "PremierMotDePasse1!" });

    const memberCookie = await loginAs(app, email, "PremierMotDePasse1!");
    const memberId = (await request(app.server).get("/api/auth/me").set("Cookie", memberCookie).set(CSRF_HEADER))
      .body.user.id;

    const resetRes = await request(app.server)
      .post(`/api/users/${memberId}/reset-password`)
      .set("Cookie", adminCookie)
      .set(CSRF_HEADER);
    expect(resetRes.status).toBe(200);

    const oldPasswordLogin = await request(app.server)
      .post("/api/auth/login")
      .send({ email, password: "PremierMotDePasse1!" });
    expect(oldPasswordLogin.status).toBe(401);

    const activateReset = await request(app.server)
      .post("/api/auth/activate")
      .send({ email, code: resetRes.body.activationCode, newPassword: "SecondMotDePasse2!" });
    expect(activateReset.status).toBe(200);

    const newLogin = await request(app.server).post("/api/auth/login").send({ email, password: "SecondMotDePasse2!" });
    expect(newLogin.status).toBe(200);
  });

  it("une réinitialisation de mot de passe révoque les sessions existantes", async () => {
    const admin = await createAdminDirectly(app);
    const adminCookie = await loginAs(app, admin.email, admin.password);
    const { email, activationCode } = await createMember(adminCookie);

    await request(app.server)
      .post("/api/auth/activate")
      .send({ email, code: activationCode, newPassword: "PremierMotDePasse1!" });
    const memberCookie = await loginAs(app, email, "PremierMotDePasse1!");
    const memberId = (await request(app.server).get("/api/auth/me").set("Cookie", memberCookie).set(CSRF_HEADER))
      .body.user.id;

    await request(app.server)
      .post(`/api/users/${memberId}/reset-password`)
      .set("Cookie", adminCookie)
      .set(CSRF_HEADER);

    const staleSessionRes = await request(app.server)
      .get("/api/auth/me")
      .set("Cookie", memberCookie)
      .set(CSRF_HEADER);
    expect(staleSessionRes.status).toBe(401);
  });
});
