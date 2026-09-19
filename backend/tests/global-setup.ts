/**
 * Démarre une base PostgreSQL jetable pour la durée des tests, puis y applique les migrations.
 *
 * Sans ce fichier, `npm test` hérite du DATABASE_URL de .env et écrit dans la base de
 * développement réelle : les fixtures des tests s'y ajoutent définitivement.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

let pg: EmbeddedPostgres | undefined;
let databaseDir: string | undefined;

export async function setup() {
  databaseDir = mkdtempSync(join(tmpdir(), "inventory-test-db-"));
  // Port décalé de celui de la base locale de développement (voir scripts/local-db.ts).
  const port = 55500 + Math.floor(Math.random() * 400);

  pg = new EmbeddedPostgres({ databaseDir, user: "test", password: "test", port, persistent: false });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("test");

  const url = `postgresql://test:test@127.0.0.1:${port}/test`;
  process.env.DATABASE_URL = url;
  // Marqueur vérifié par les tests eux-mêmes : c'est le garde-fou qui empêche une
  // exécution sur une base réelle si ce fichier n'a pas tourné.
  process.env.INVENTORY_TEST_DB = "1";

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}

export async function teardown() {
  await pg?.stop();
  if (databaseDir) rmSync(databaseDir, { recursive: true, force: true });
}
