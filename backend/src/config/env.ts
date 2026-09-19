import { config as loadDotenv } from "dotenv";
import { z } from "zod";

// N'écrase jamais des variables déjà présentes dans l'environnement (utile en production,
// où elles sont généralement injectées par l'orchestrateur plutôt que lues depuis un fichier).
loadDotenv();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL est requis"),
  COOKIE_SECRET: z.string().min(32, "COOKIE_SECRET doit faire au moins 32 caractères"),
  CORS_ORIGIN: z.string().min(1, "CORS_ORIGIN est requis"),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Configuration invalide (variables d'environnement) :");
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
