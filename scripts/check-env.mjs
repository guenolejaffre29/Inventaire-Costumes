/**
 * Vérifie les variables d'environnement avant de lancer quoi que ce soit.
 *
 * Sans ce contrôle, une variable oubliée chez l'hébergeur se manifeste par une erreur
 * interne de Prisma (« Environment variable not found », code P1012, contexte getConfig)
 * qui n'indique ni où la définir ni ce qu'on attend comme valeur.
 */

const CHECKS = [
  {
    name: "DATABASE_URL",
    hint:
      "Adresse de la base PostgreSQL.\n" +
      "      Sur Railway : ajoutez une base (New → Database → PostgreSQL), puis, dans l'onglet\n" +
      "      Variables du service, créez DATABASE_URL avec la valeur ${{Postgres.DATABASE_URL}}.",
    validate: (v) =>
      v.startsWith("postgres://") || v.startsWith("postgresql://")
        ? null
        : "doit commencer par postgresql:// (ou postgres://)",
  },
  {
    name: "COOKIE_SECRET",
    hint: "Clé de signature des cookies de session.\n      Générez-la avec : openssl rand -hex 32",
    validate: (v) => (v.length >= 32 ? null : `doit faire au moins 32 caractères (actuellement ${v.length})`),
  },
  {
    name: "CORS_ORIGIN",
    hint:
      "URL publique de l'application, par exemple https://inventaire-production.up.railway.app\n" +
      "      (plusieurs adresses possibles, séparées par des virgules).",
    validate: () => null,
  },
];

const problems = [];
for (const check of CHECKS) {
  const value = process.env[check.name];
  if (!value) {
    problems.push({ name: check.name, reason: "absente", hint: check.hint });
    continue;
  }
  const invalid = check.validate(value);
  if (invalid) problems.push({ name: check.name, reason: invalid, hint: check.hint });
}

if (problems.length > 0) {
  const lines = [
    "",
    "  Démarrage impossible : la configuration est incomplète.",
    "",
    ...problems.flatMap((p) => [`  ✗ ${p.name} — ${p.reason}`, `      ${p.hint}`, ""]),
    "  Ces variables se définissent chez l'hébergeur (onglet Variables), jamais dans le code.",
    "  Voir la section « Déploiement sur Railway » du README.",
    "",
  ];
  console.error(lines.join("\n"));
  process.exit(1);
}
