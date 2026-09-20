import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createTestApp, loginAs, uniqueSuffix } from "./helpers.js";

/**
 * L'inventaire est partagé par toute l'installation : d'autres fichiers de test y laissent
 * leurs propres articles. Ces tests créent donc leurs propres catégories (fraîches, jamais
 * utilisées ailleurs) pour vérifier des valeurs directes exactes, et mesurent le total général
 * en écart (avant/après) plutôt qu'en valeur absolue.
 */
describe("Valeur de l'inventaire par catégorie", () => {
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

  async function createCategory(name: string, parentId?: string) {
    const res = await request(app.server)
      .post("/api/categories")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name, parentId });
    expect(res.status).toBe(201);
    return res.body.category.id as string;
  }

  async function createItem(name: string, categoryId: string, quantity: number, estimatedValue: number | null) {
    const res = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name, categoryId, quantity, estimatedValue });
    expect(res.status).toBe(201);
    return res.body.item.id as string;
  }

  function fetchValues() {
    return request(app.server).get("/api/categories/values").set("Cookie", cookie).set(CSRF_HEADER);
  }

  it("calcule la valeur directe d'une catégorie comme prix par pièce × quantité", async () => {
    const categoryId = await createCategory(`Feutrine ${sfx}`);
    // 3 pièces à 10€ l'unité (30€) + 2 pièces à 5€ l'unité (10€) = 40€ pour cette catégorie.
    await createItem(`Chapeau feutrine ${sfx}`, categoryId, 3, 10);
    await createItem(`Écharpe feutrine ${sfx}`, categoryId, 2, 5);

    const res = await fetchValues();
    expect(res.status).toBe(200);
    const entry = res.body.values.find((v: { categoryId: string }) => v.categoryId === categoryId);
    expect(entry.directValue).toBeCloseTo(40, 2);
    expect(entry.directItemCount).toBe(2);
    expect(entry.directQuantity).toBe(5);
    expect(entry.totalValue).toBeCloseTo(40, 2);
  });

  it("cumule la valeur des sous-catégories sur la catégorie parente", async () => {
    const parentId = await createCategory(`Garçons ${sfx}`);
    const childId = await createCategory(`Costume civil ${sfx}`, parentId);
    await createItem(`Gilet civil ${sfx}`, childId, 4, 15); // 60€

    const res = await fetchValues();
    const parentEntry = res.body.values.find((v: { categoryId: string }) => v.categoryId === parentId);
    const childEntry = res.body.values.find((v: { categoryId: string }) => v.categoryId === childId);

    // Rien n'est directement rattaché au parent : sa valeur directe est nulle...
    expect(parentEntry.directValue).toBe(0);
    // ...mais sa valeur cumulée reprend celle de sa sous-catégorie.
    expect(parentEntry.totalValue).toBeCloseTo(60, 2);
    expect(childEntry.directValue).toBeCloseTo(60, 2);
    expect(childEntry.totalValue).toBeCloseTo(60, 2);
  });

  it("change quand la quantité change (la valeur porte sur un exemplaire)", async () => {
    const categoryId = await createCategory(`Rubans ${sfx}`);
    const itemId = await createItem(`Ruban ${sfx}`, categoryId, 2, 8); // 16€

    const before = await fetchValues();
    const entryBefore = before.body.values.find((v: { categoryId: string }) => v.categoryId === categoryId);
    expect(entryBefore.directValue).toBeCloseTo(16, 2);

    await request(app.server)
      .post(`/api/clothes/${itemId}/adjust-quantity`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ delta: 3 }); // 5 pièces désormais

    const after = await fetchValues();
    const entryAfter = after.body.values.find((v: { categoryId: string }) => v.categoryId === categoryId);
    expect(entryAfter.directValue).toBeCloseTo(40, 2); // 5 × 8€, sans toucher au prix unitaire
  });

  it("compte les articles sans valeur renseignée sans les faire échouer", async () => {
    const categoryId = await createCategory(`Sans prix ${sfx}`);
    await createItem(`Article sans valeur ${sfx}`, categoryId, 1, null);

    const res = await fetchValues();
    const entry = res.body.values.find((v: { categoryId: string }) => v.categoryId === categoryId);
    expect(entry.directValue).toBe(0);
    expect(entry.directUnpricedCount).toBe(1);
  });

  it("le total général augmente exactement de la valeur des articles ajoutés", async () => {
    const before = await fetchValues();
    const grandTotalBefore = before.body.grandTotal as number;

    const categoryId = await createCategory(`Delta total ${sfx}`);
    await createItem(`Article delta ${sfx}`, categoryId, 2, 12); // +24€

    const after = await fetchValues();
    expect(after.body.grandTotal - grandTotalBefore).toBeCloseTo(24, 2);
  });
});
