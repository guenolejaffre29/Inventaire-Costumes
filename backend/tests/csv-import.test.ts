import type { FastifyInstance } from "fastify";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CSRF_HEADER, createAdminDirectly, createTestApp, loginAs, uniqueSuffix } from "./helpers.js";

const HEADER = [
  "reference",
  "nom",
  "categorie",
  "taille",
  "couleur",
  "etat",
  "emplacement",
  "quantite",
  "valeur_estimee",
  "statut",
  "emprunte_par",
  "description",
];

function csvOf(rows: Record<string, string>[]): string {
  const lines = [HEADER.join(",")];
  for (const row of rows) {
    lines.push(HEADER.map((key) => row[key] ?? "").join(","));
  }
  return lines.join("\n") + "\n";
}

describe("Import CSV", () => {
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

  it("crée des articles depuis un CSV, en créant catégorie/état à la volée", async () => {
    const csv = csvOf([
      {
        reference: `IMP-${sfx}`,
        nom: `Veste importée ${sfx}`,
        categorie: `Vestes Import ${sfx}`,
        taille: "L",
        couleur: "Vert",
        etat: `Bon état import ${sfx}`,
        quantite: "3",
        valeur_estimee: "42.5",
        statut: "disponible",
        description: "Importé depuis un test",
      },
    ]);

    const res = await request(app.server)
      .post("/api/clothes/import")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ csv });

    expect(res.status).toBe(200);
    expect(res.body.created).toBe(1);
    expect(res.body.updated).toBe(0);
    expect(res.body.errors).toEqual([]);

    const listRes = await request(app.server)
      .get("/api/clothes")
      .query({ search: `Veste importée ${sfx}` })
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    const item = listRes.body.items[0];
    expect(item.reference).toBe(`IMP-${sfx}`);
    expect(item.quantity).toBe(3);
    expect(item.category.name).toBe(`Vestes Import ${sfx}`);
  });

  it("met à jour un article existant quand la référence correspond, et journalise le mouvement de stock", async () => {
    const createRes = await request(app.server)
      .post("/api/clothes")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ name: `Pull à mettre à jour ${sfx}`, quantity: 2 });
    const reference = createRes.body.item.reference;

    const csv = csvOf([{ reference, nom: `Pull mis à jour ${sfx}`, quantite: "5" }]);

    const res = await request(app.server)
      .post("/api/clothes/import")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ csv });

    expect(res.body.created).toBe(0);
    expect(res.body.updated).toBe(1);

    const movementsRes = await request(app.server)
      .get(`/api/clothes/${createRes.body.item.id}/movements`)
      .set("Cookie", cookie)
      .set(CSRF_HEADER);
    expect(movementsRes.body.movements.some((m: { reason: string }) => m.reason === "Import CSV (mise à jour)")).toBe(
      true,
    );
  });

  it("ignore les lignes invalides sans faire échouer tout l'import", async () => {
    const csv = csvOf([
      {},
      { nom: `Article quantité invalide ${sfx}`, quantite: "pas-un-nombre" },
      { nom: `Article valide ${sfx}`, quantite: "4" },
    ]);

    const res = await request(app.server)
      .post("/api/clothes/import")
      .set("Cookie", cookie)
      .set(CSRF_HEADER)
      .send({ csv });

    expect(res.body.created).toBe(1);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
  });
});
