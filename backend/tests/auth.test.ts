import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createTestApp, extractCookie } from "./helpers.js";

describe("Authentification", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("refuse un mot de passe incorrect", async () => {
    const { email } = await createAdminDirectly(app);
    const res = await request(app.server).post("/api/auth/login").send({ email, password: "wrong-password" });
    expect(res.status).toBe(401);
  });

  it("connecte un utilisateur avec les bons identifiants et pose un cookie de session", async () => {
    const { email, password } = await createAdminDirectly(app);
    const res = await request(app.server).post("/api/auth/login").send({ email, password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("verrouille le compte après 5 échecs de connexion", async () => {
    const { email } = await createAdminDirectly(app);
    for (let i = 0; i < 5; i++) {
      await request(app.server).post("/api/auth/login").send({ email, password: "wrong" });
    }
    const res = await request(app.server).post("/api/auth/login").send({ email, password: "wrong" });
    expect(res.status).toBe(429);
  });

  it("rejette /api/auth/me sans session", async () => {
    const res = await request(app.server).get("/api/auth/me").set(CSRF_HEADER);
    expect(res.status).toBe(401);
  });

  it("retourne l'utilisateur courant avec une session valide", async () => {
    const { email, password } = await createAdminDirectly(app);
    const loginRes = await request(app.server).post("/api/auth/login").send({ email, password });
    const cookie = extractCookie(loginRes, "session_id");

    const meRes = await request(app.server).get("/api/auth/me").set("Cookie", cookie).set(CSRF_HEADER);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(email);
  });

  it("signale le guide de démarrage comme non vu, puis le mémorise", async () => {
    const { email, password } = await createAdminDirectly(app);
    const loginRes = await request(app.server).post("/api/auth/login").send({ email, password });
    // Le drapeau doit déjà être dans la réponse de connexion : c'est elle qui déclenche le guide.
    expect(loginRes.body.user.hasSeenTutorial).toBe(false);
    const cookie = extractCookie(loginRes, "session_id");

    const seenRes = await request(app.server)
      .post("/api/auth/tutorial-seen")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({});
    expect(seenRes.status).toBe(200);

    const meRes = await request(app.server).get("/api/auth/me").set("Cookie", cookie).set(CSRF_HEADER);
    expect(meRes.body.user.hasSeenTutorial).toBe(true);
  });

  it("refuse de marquer le guide comme vu sans session", async () => {
    const res = await request(app.server).post("/api/auth/tutorial-seen").set(CSRF_HEADER).send({});
    expect(res.status).toBe(401);
  });

  it("refuse le changement de mot de passe avec un mauvais mot de passe actuel", async () => {
    const { email, password } = await createAdminDirectly(app);
    const loginRes = await request(app.server).post("/api/auth/login").send({ email, password });
    const cookie = extractCookie(loginRes, "session_id");

    const res = await request(app.server)
      .post("/api/auth/change-password")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ currentPassword: "wrong", newPassword: "BrandNewPassw0rd!" });
    expect(res.status).toBe(401);
  });

  it("révoque la session après déconnexion", async () => {
    const { email, password } = await createAdminDirectly(app);
    const loginRes = await request(app.server).post("/api/auth/login").send({ email, password });
    const cookie = extractCookie(loginRes, "session_id");

    await request(app.server).post("/api/auth/logout").set("Cookie", cookie).set(CSRF_HEADER);

    const meRes = await request(app.server).get("/api/auth/me").set("Cookie", cookie).set(CSRF_HEADER);
    expect(meRes.status).toBe(401);
  });

  it("bloque une requête mutante sans en-tête anti-CSRF", async () => {
    const { email, password } = await createAdminDirectly(app);
    const loginRes = await request(app.server).post("/api/auth/login").send({ email, password });
    const cookie = extractCookie(loginRes, "session_id");

    const res = await request(app.server)
      .post("/api/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: password, newPassword: "BrandNewPassw0rd!" });
    expect(res.status).toBe(403);
  });
});
