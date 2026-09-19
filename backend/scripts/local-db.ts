/**
 * Base PostgreSQL locale, sans Docker ni droits administrateur : utile pour développer ou
 * utiliser l'application sur une machine où Docker n'est pas installé. Les données sont
 * stockées dans backend/.local-db (ignoré par Git) et persistent d'un lancement à l'autre.
 *
 * Usage : npx tsx scripts/local-db.ts start|stop|status
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", ".local-db");
const PORT = 55432;
const USER = "inventory";
const PASSWORD = "inventory";
const DB_NAME = "inventory";

export const LOCAL_DATABASE_URL = `postgresql://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DB_NAME}?schema=public`;

function createInstance() {
  return new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
  });
}

async function start() {
  const pg = createInstance();
  const isNew = !existsSync(DATA_DIR);
  if (isNew) {
    await pg.initialise();
  }
  await pg.start();
  if (isNew) {
    await pg.createDatabase(DB_NAME);
  }
  console.log(`Base PostgreSQL locale démarrée sur le port ${PORT}.`);
  console.log(`DATABASE_URL=${LOCAL_DATABASE_URL}`);
  console.log("Laissez ce processus tourner tant que vous utilisez l'application (Ctrl+C pour l'arrêter).");
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      await pg.stop();
      process.exit(0);
    });
  }
  // Empêche le script de se terminer : la base tourne tant que ce process vit.
  await new Promise(() => {});
}

async function status() {
  if (!existsSync(DATA_DIR)) {
    console.log("Base locale jamais initialisée. Lancez `npx tsx scripts/local-db.ts start`.");
    return;
  }
  console.log(`Répertoire de données présent : ${DATA_DIR}`);
  console.log(`DATABASE_URL=${LOCAL_DATABASE_URL}`);
}

const command = process.argv[2];
if (command === "start") {
  start().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (command === "status") {
  status();
} else {
  console.error("Usage: npx tsx scripts/local-db.ts start|status");
  process.exit(1);
}
