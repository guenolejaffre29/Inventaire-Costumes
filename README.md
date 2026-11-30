# Inventaire Vestimentaire

Application de gestion d'inventaire de vêtements, multi-appareils, avec base de données centralisée.

- **Frontend** : React + TypeScript + Vite, PWA responsive (Tailwind CSS)
- **Backend** : Node.js + TypeScript + Fastify, API REST
- **Base de données** : PostgreSQL (via Prisma ORM)
- **Authentification** : sessions serveur (cookie httpOnly), mots de passe hachés en Argon2id

Voir [docs/architecture.md](docs/architecture.md) pour le détail des choix techniques et le schéma de base de données.

## Démarrage rapide (sans Docker, sans droits admin)

```bash
./start-local.sh
```

Démarre une base PostgreSQL locale persistante (stockée dans `backend/.local-db`, aucune installation système requise), le backend et le frontend. L'application est ensuite sur `http://localhost:5173`. Ctrl+C arrête les trois processus. Fonctionne sur Linux/macOS ; sur Windows, lancez les trois commandes du script manuellement dans des terminaux séparés (voir §4 option C, §6, §7), ou utilisez Docker (§10).

### Sauvegardes

Toutes vos données (comptes, vêtements, catégories, historique) tiennent dans un seul fichier PostgreSQL local — sans sauvegarde, tout perdre est possible (disque défaillant, erreur de manipulation). Pensez à sauvegarder régulièrement :

```bash
cd backend
npm run db:backup                          # écrit backend/backups/backup-<date>.json
```

Gardez aussi une copie de ce fichier **hors de la machine** (clé USB, cloud...) — un fichier sur le même disque ne protège pas d'une panne de disque. Pour restaurer (efface la base actuelle, à utiliser uniquement sur une base vide ou en connaissance de cause) :

```bash
npm run db:restore -- backups/backup-2026-09-17T13-56-22-688Z.json --force
```

## 1. Prérequis

- [Node.js](https://nodejs.org/) **20 LTS ou supérieur** (obligatoire : la génération du service worker du mode hors-ligne échoue sur Node 18), et npm. Le plus simple sans droits admin : [nvm](https://github.com/nvm-sh/nvm), puis `nvm install 20` — un fichier `.nvmrc` est fourni à la racine (`nvm use`). `start-local.sh` bascule automatiquement dessus s'il est installé.
- Rien d'autre n'est strictement nécessaire : la base de données peut tourner sans installation grâce à l'option C du §4 (pas de PostgreSQL ni de Docker à installer pour développer ou utiliser l'application en local)
- Pour un vrai déploiement multi-appareils avec HTTPS : [Docker](https://www.docker.com/) et Docker Compose (voir §10)

Fonctionne sur Windows, macOS et Linux.

## 2. Installation

```bash
git clone <url-du-dépôt>
cd ClaudeTAF
```

Deux applications séparées à installer :

```bash
cd backend && npm install
cd ../frontend && npm install
```

## 3. Configuration

Le backend se configure via des variables d'environnement (jamais de secret dans le code).

```bash
cd backend
cp .env.example .env
```

Éditez `backend/.env` :
- `DATABASE_URL` : chaîne de connexion PostgreSQL
- `COOKIE_SECRET` : générez une valeur aléatoire avec `openssl rand -hex 32`
- `CORS_ORIGIN` : URL du frontend (`http://localhost:5173` en développement)

Voir [backend/.env.example](backend/.env.example) pour la liste complète et leur description.

## 4. Création de la base de données

**Option A — PostgreSQL via Docker (recommandé pour développer sans rien installer) :**

```bash
docker run -d --name inventory-db \
  -e POSTGRES_USER=inventory -e POSTGRES_PASSWORD=inventory -e POSTGRES_DB=inventory \
  -p 5432:5432 postgres:16-alpine
```

Utilisez alors `DATABASE_URL="postgresql://inventory:inventory@localhost:5432/inventory?schema=public"` dans `backend/.env`.

**Option B — PostgreSQL installé localement :** créez une base et un utilisateur, puis renseignez `DATABASE_URL` en conséquence.

**Option C — base locale sans rien installer (ni Docker, ni droits admin) :**

```bash
cd backend
npm run db:start
```

Démarre un vrai PostgreSQL (embarqué via le paquet npm `embedded-postgres`, aucune installation système) dont les données persistent dans `backend/.local-db` d'un lancement à l'autre. Laissez ce terminal ouvert tant que vous utilisez l'application ; `backend/.env.example` est déjà préconfiguré pour s'y connecter (`DATABASE_URL` sur le port 55432). `npm run db:status` indique si la base a déjà été initialisée.

Une fois la base accessible (une des trois options ci-dessus), appliquez le schéma :

```bash
cd backend
npm run prisma:migrate      # crée les tables (développement)
npm run prisma:seed         # crée un compte administrateur + données de démonstration
```

La commande de seed affiche l'email et le **code de connexion** du compte administrateur créé — notez-le, il n'est affiché qu'une seule fois et expire au bout de 48h. Rendez-vous sur `http://localhost:5173/activate` pour l'utiliser et définir votre mot de passe. Les données de démonstration (`T-shirt Nike noir`, `Jean Levi's bleu`, etc.) sont clairement identifiées comme telles dans leur description et peuvent être supprimées librement depuis l'application.

### Import de l'inventaire réel (Kevrenn)

[backend/scripts/import-legacy-inventory.ts](backend/scripts/import-legacy-inventory.ts) importe les données réelles extraites des classeurs Excel d'origine (524 vêtements, catégories `Garçons`/`Filles` avec une sous-catégorie par feuille, référence = code du classeur quand il existe). Les données nettoyées sont dans [legacy-inventory-data.json](backend/scripts/legacy-inventory-data.json) à côté.

```bash
cd backend
npm run prisma:migrate
npx tsx scripts/import-legacy-inventory.ts "votre@email.com" "Votre Nom"
```

Le script est idempotent (il ne fait rien si le compte a déjà des vêtements) et affiche à la fin la liste des articles importés à quantité 0 : ce sont des lignes où le classeur d'origine ne donnait pas de quantité exploitable sans ambiguïté (ex. taille de chaussure au lieu d'un nombre) — à corriger manuellement dans l'application après import.

## 5. Variables d'environnement

| Fichier | Usage |
|---|---|
| `backend/.env` | Configuration du serveur API (voir `.env.example`) |
| `.env` (racine) | Configuration de `docker-compose.yml` pour un déploiement complet (voir `.env.example` à la racine) |

## 6. Lancement du backend (développement)

```bash
cd backend
npm run dev
```

L'API démarre sur `http://localhost:3001`. Vérifiez avec `curl http://localhost:3001/api/health`.

## 7. Lancement du frontend (développement)

```bash
cd frontend
npm run dev
```

L'application est accessible sur `http://localhost:5173` (le serveur de développement Vite redirige automatiquement `/api/*` vers le backend).

## 8. Lancement des tests

```bash
cd backend && npm test    # tests d'intégration API (102 tests)
cd frontend && npm test   # tests de composants/logique (47 tests)
```

Les tests backend (authentification, rôles, inventaire commun à tous les comptes, gestion des costumes, personnes et emprunts, import CSV, tableau de bord) démarrent **leur propre base PostgreSQL jetable** (`backend/tests/global-setup.ts`), détruite à la fin : le `DATABASE_URL` de votre `.env` n'est jamais touché. Un test lancé sans ce dispositif refuse de démarrer, pour qu'aucune fixture ne puisse atterrir dans vos données réelles. Les tests frontend (Vitest + Testing Library) n'ont besoin de rien de spécial.

## 9. Build de production

```bash
cd backend && npm run build     # -> backend/dist
cd frontend && npm run build    # -> frontend/dist
```

## 10. Déploiement

Le moyen le plus simple est Docker Compose, qui démarre PostgreSQL, l'API et le frontend (servi par Caddy, avec HTTPS automatique) :

```bash
cp .env.example .env
# éditez .env : mot de passe DB, COOKIE_SECRET, DOMAIN (votre nom de domaine public)
docker compose up -d --build
```

- Pointez votre nom de domaine (enregistrement DNS A/AAAA) vers le serveur, puis renseignez-le dans `DOMAIN` : Caddy obtient et renouvelle automatiquement un certificat Let's Encrypt, aucune configuration TLS manuelle n'est nécessaire. Renseignez aussi `PUBLIC_ORIGIN=https://votre-domaine` (utilisé comme origine autorisée par l'API).
- En local sans domaine, laissez `DOMAIN=localhost` : l'application est accessible en HTTP sur `http://localhost`.
- Les migrations de base de données sont appliquées automatiquement au démarrage du conteneur backend (`prisma migrate deploy`).
- Pour créer le premier compte administrateur en production : `docker compose exec backend npx tsx prisma/seed.ts` (affiche un code de connexion à usage unique, à utiliser sur `/activate`). Inutile si vous reprenez une sauvegarde : elle contient déjà les comptes.

### Reprendre un inventaire local existant sur le serveur

Pour transférer les données déjà saisies en local (comptes, vêtements, catégories, emprunts) vers le déploiement :

```bash
# 1. Sur la machine locale : exporter la base
cd backend && npm run db:backup          # écrit backend/backups/backup-<date>.json

# 2. Copier le fichier sur le serveur
scp backend/backups/backup-<date>.json utilisateur@serveur:/tmp/

# 3. Sur le serveur : injecter le fichier dans le conteneur puis restaurer
docker compose cp /tmp/backup-<date>.json backend:/tmp/backup.json
docker compose exec backend npm run db:restore -- /tmp/backup.json --force
```

`--force` est obligatoire dès que la base cible contient déjà un compte (elle est alors entièrement remplacée). Les sessions sont effacées au passage : chacun devra se reconnecter.

**Sauvegardes de production** : `docker compose exec backend npm run db:backup` écrit un JSON dans le conteneur (`docker compose cp` pour le récupérer), ou directement au niveau PostgreSQL avec `docker compose exec db pg_dump -U inventory inventory > backup.sql`. À automatiser via une tâche planifiée (cron/systemd timer) et à copier **hors du serveur** — une sauvegarde sur la machine qu'elle protège ne protège de rien.

### Déploiement automatique sur le VPS OVH

L'instance de production tourne sur un VPS OVH (`ubuntu@51.222.86.207`, https://inventaire-kevrenn.fr) avec la configuration Docker Compose ci-dessus. À chaque push sur `main`, le workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) se connecte au VPS et lance `~/deploy-inventaire.sh` (récupère `origin/main` puis `docker compose up -d --build`). La clé du secret `VPS_SSH_KEY` est restreinte côté serveur à ce seul script. Le workflow peut aussi être relancé à la main depuis l'onglet *Actions*.

Une sauvegarde `pg_dump` est faite chaque nuit à 3h30 dans `~/backups/` sur le VPS (14 jours conservés) — à copier régulièrement hors du serveur.

Alternative sans Docker : un hébergeur PostgreSQL managé (Neon, Supabase) + un hébergeur Node.js (Render, Railway) pour le backend + n'importe quel hébergement de fichiers statiques pour le build du frontend, en configurant les mêmes variables d'environnement.

## Déploiement sur Railway

Railway fait tourner un serveur Node permanent et fournit PostgreSQL : l'application y va sans modification. **Un seul service** sert à la fois l'API et l'application web (`backend/src/plugins/static-frontend.ts`), ce qui donne une seule URL, un cookie de session en même origine et aucune configuration CORS à gérer.

1. **Nouveau projet** → *Deploy from GitHub repo* → ce dépôt.
2. **Ajoutez une base** : *New* → *Database* → *PostgreSQL*. Railway crée la variable `DATABASE_URL`.
3. **Variables du service applicatif** (onglet *Variables*) :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (référence à la base du projet) |
   | `COOKIE_SECRET` | une valeur aléatoire : `openssl rand -hex 32` — jamais celle du fichier d'exemple |
   | `CORS_ORIGIN` | l'URL publique du service, ex. `https://inventaire-production.up.railway.app` |
   | `NODE_ENV` | `production` |
   | `SESSION_TTL_DAYS` | `30` (facultatif) |

   `PORT` est injecté par Railway et `HOST` vaut `0.0.0.0` par défaut : rien à définir.

4. **Générez le domaine** (*Settings* → *Networking* → *Generate Domain*), puis reportez-le dans `CORS_ORIGIN` et redéployez.
5. **Ouvrez l'URL immédiatement** pour faire la première configuration (voir la section suivante) — avant de diffuser l'adresse.

### Si le déploiement plante

**Pendant la construction**, `tsc: not found` (ou `vite: not found`) signifie que les dépendances de développement n'ont pas été installées : l'hébergeur définit `NODE_ENV=production`, et `npm ci` les omet alors — or `tsc`, `vite` et `tailwind` en font partie. C'est pourquoi les scripts de build de ce dépôt passent explicitement `--include=dev`.

### Si le déploiement plante au démarrage

`npm start` vérifie d'abord la configuration et affiche précisément ce qui manque. Une erreur Prisma `P1012 — Environment variable not found: DATABASE_URL` signifie que la base n'est pas reliée au service : ajoutez PostgreSQL au projet (étape 2), puis la variable `DATABASE_URL` sur le service applicatif (étape 3). La construction, elle, n'a pas besoin de la base : elle réussit même sans ces variables.

Le build et le démarrage sont décrits par [railway.json](railway.json) et les scripts du `package.json` à la racine : `npm run build` compile le frontend puis le backend, `npm start` applique les migrations Prisma **avant** de démarrer le serveur. Le point de santé `/api/health` sert de *healthcheck*.

Pour mettre à jour : `git push` sur `main`, Railway reconstruit et redéploie, et les appareils déjà installés proposent la mise à jour (voir « Mises à jour »).

## Premier lancement d'un déploiement

Sur une installation neuve (base vide, aucun compte), l'application affiche automatiquement un écran de **première configuration** qui pose deux questions :

1. **L'inventaire de départ** — soit reprendre celui livré avec l'application (`backend/prisma/seed-data/inventaire-initial.json` : costumes, catégories, emplacements, états, personnes et emprunts), soit **partir de zéro** pour une autre association, avec seulement les catégories et états par défaut.
2. **Le compte administrateur** — nom et email. Aucun mot de passe n'est saisi là : un code de connexion à usage unique s'affiche, et sert à définir le mot de passe sur `/activate`. Ce premier compte est le **superadministrateur** de l'installation.

Ces routes (`/api/setup`) sont les seules non authentifiées qui écrivent. Elles **ne répondent que tant qu'aucun compte n'existe** et se ferment définitivement dès la configuration faite. Conséquence pratique : faites cette configuration **juste après avoir déployé**, avant de diffuser l'adresse — entre la mise en ligne et la configuration, quiconque connaît l'URL peut remplir ce formulaire et en devenir le superadministrateur définitif (c'est ce qui se passe si quelqu'un teste le lien avant vous).

### Verrouiller la première configuration (optionnel)

Pour ne pas dépendre uniquement de la rapidité à faire cette configuration, définissez la variable d'environnement **`SETUP_TOKEN`** (une valeur au choix, par exemple `openssl rand -hex 16`) sur le service applicatif. L'écran de configuration exige alors ce code, connu de vous seul : quelqu'un d'autre ouvrant le lien avant vous voit le formulaire mais ne peut pas le valider.

Cette variable est optionnelle et sans effet une fois l'installation faite (les routes `/api/setup` sont de toute façon fermées à ce moment-là) : vous pouvez l'ajouter, la retirer ou la changer sans risque pour une installation déjà configurée.

### Démarrer un nouvel inventaire séparé (nouveau client, nouvelle association)

Une installation = une base de données = un inventaire : il n'y a pas de bascule entre plusieurs inventaires à l'intérieur d'un même déploiement. Pour un client différent, il faut un **nouveau déploiement avec sa propre base**, en répétant les étapes de la section « Déploiement sur Railway » ci-dessus dans un **nouveau projet** Railway (pas un service ajouté à l'existant).

Le lien « Commencer un nouvel inventaire » de l'écran de connexion (page `/nouvel-inventaire`) rappelle cette marche à suivre ; sur une installation elle-même vierge, il mène directement à la configuration plutôt qu'à ces explications.

Pour regénérer le fichier de données livré à partir de l'inventaire courant :

```bash
cd backend && npx tsx scripts/export-seed-data.ts
```

Il ne contient **jamais** de compte, de session ni d'empreinte de mot de passe : uniquement l'inventaire. Chaque ligne importée est attribuée au compte fondateur créé lors de la configuration.

## Mises à jour

L'application est une PWA : le navigateur garde en cache la version installée. Quand vous déployez une nouvelle version (push puis redéploiement chez l'hébergeur), les appareils **ne basculent pas tout seuls** — chacun voit apparaître « Une nouvelle version est disponible » avec le choix **Mettre à jour** ou **Plus tard**. Tant que la personne n'accepte pas, elle continue sur sa version : personne n'est interrompu en pleine saisie.

La vérification a lieu à l'ouverture de l'application, une fois par heure, et à chaque retour en ligne. Accepter recharge la page, et les autres onglets ouverts se rechargent aussi.

Côté serveur, un redéploiement doit appliquer les migrations de base de données avant de démarrer l'API :

```bash
npm run prisma:deploy && npm start
```

## Comptes et première connexion

Les comptes ne s'auto-créent pas : un administrateur crée chaque compte (script `prisma:seed` pour le premier admin, puis depuis **Paramètres → Utilisateurs** dans l'application). La création génère un **code de connexion** à usage unique (valable 48h, affiché une seule fois à l'admin) : la personne concernée l'utilise sur `/activate` pour définir son propre mot de passe. Même mécanisme pour réinitialiser un mot de passe oublié (« Réinitialiser le mot de passe » dans la liste des utilisateurs).

### Rôles

| Rôle | Peut faire |
|---|---|
| **Superadministrateur** | Tout ce que fait un administrateur, plus la gestion des comptes administrateurs (création, désactivation, suppression, réinitialisation). Compte unique — le compte fondateur — garanti par un index unique partiel en base. Il ne peut être ni supprimé, ni désactivé, ni déclassé, y compris par lui-même, et le rôle n'est pas attribuable via l'application. |
| **Administrateur** | Gère l'inventaire et les comptes **membres, modificateurs et lecteurs**. Il ne peut pas toucher aux autres administrateurs ni au superadministrateur. Plusieurs administrateurs sont possibles. |
| **Membre** | Accès complet à l'inventaire : costumes, personnes, emprunts, **et** sa structure (catégories, emplacements, états). Pas d'accès à la gestion des comptes. |
| **Modificateur** | Crée, modifie et supprime costumes, personnes et emprunts (quantités, état, référence compris) — l'usage courant, au jour le jour. Ne peut ni créer/modifier/supprimer une catégorie, un emplacement ou un état, ni gérer de compte ; ces écrans restent visibles en lecture seule. |
| **Lecteur** | Consultation seule de tout l'inventaire (costumes, emprunts, personnes, catégories, emplacements, historique, valeur). Aucune action de modification nulle part. |

**Aucun rôle ne donne accès aux mots de passe des autres comptes** — ils sont hachés en Argon2id, donc illisibles par construction, y compris pour le superadministrateur. Pour rendre l'accès à quelqu'un (mot de passe oublié, compte repris), le superadministrateur génère un **code de connexion** depuis la liste des utilisateurs : l'ancien mot de passe est immédiatement invalidé, les sessions révoquées, et la personne choisit un nouveau mot de passe elle-même.

Le rôle d'un compte existant peut être **changé à tout moment** depuis la liste des utilisateurs (menu déroulant sur sa ligne), avec la même hiérarchie que pour la création : un administrateur ordinaire ne le fait que pour un membre/modificateur/lecteur, seul le superadministrateur peut promouvoir quelqu'un administrateur, et le compte superadministrateur lui-même n'est jamais concerné.

Un compte peut être **désactivé** (il pourra être réactivé plus tard) ou **supprimé définitivement**. Dans les deux cas les sessions ouvertes sont révoquées immédiatement. Une suppression ne retire jamais de l'inventaire ce que la personne a saisi (costumes, catégories, personnes, emprunts, journal) : seul le lien vers son compte est détaché, l'auteur devient simplement inconnu. Un administrateur ne peut pas supprimer son propre compte, ce qui garantit qu'il reste toujours au moins un administrateur.

Si la personne utilisait l'application **hors ligne** au moment de la suppression, les actions qu'elle n'avait pas encore synchronisées sont refusées par le serveur : l'application le lui signale et vide sa file d'attente, ces actions ne sont donc pas prises en compte.

## Identification des articles

Chaque vêtement est identifié par sa **référence interne**, générée automatiquement à partir des initiales du nom (ex. « Gilet ville noir » → `GVN-001`) si elle n'est pas renseignée. Elle peut aussi être choisie librement à la création, et changée à tout moment depuis la fiche de l'article — elle doit alors rester unique dans tout l'inventaire. Pas de photo, pas de code-barres ni de QR code dans cette version.

## Valeur de l'inventaire

La **valeur estimée** saisie sur un article s'entend **par pièce** : la fiche d'un costume affiche à la fois ce prix unitaire et la valeur totale (prix unitaire × quantité), qui évolue donc avec le stock. L'onglet **Valeur** ventile cette valeur totale par catégorie, avec cumul sur les sous-catégories (une catégorie racine comme « Garçons » ne porte généralement aucun article en direct, sa valeur vient entièrement de ses sous-catégories).

## Prêter depuis la fiche d'une personne

Dans l'onglet **Emprunts**, la fiche d'une personne propose « Prêter une pièce » : une recherche (nom, référence, catégorie) reste sur cette page et permet de prêter directement une pièce disponible, sans passer par la fiche de l'article.

## Feuille de route

Le MVP couvre : authentification par codes de connexion, gestion complète des vêtements (CRUD, recherche, filtres, tri), catégories et emplacements hiérarchiques, états configurables, gestion des quantités avec historique des mouvements, tableau de bord avec statistiques, historique des actions, interface responsive avec mode sombre.

L'import/export CSV est disponible directement dans l'application (boutons « Exporter en CSV » / « Importer un CSV » sur la page Vêtements) :
- **Export** — toutes les colonnes utiles (référence, nom, catégorie, état, emplacement, quantité, valeur, disponibilité, emprunteurs, description).
- **Import** — réutilise le même format. Une ligne dont la **référence correspond à un article existant** le met à jour (avec journalisation du mouvement de stock si la quantité change) ; sinon un nouvel article est créé (référence auto-générée si la colonne est vide). Catégorie/état/emplacement sont créés automatiquement s'ils n'existent pas encore. Les lignes invalides (nom ou quantité manquants/incorrects) sont signalées sans bloquer le reste de l'import.

Le tableau de bord affiche aussi l'évolution de la quantité totale sur 12 mois (`GET /api/dashboard/history`). Sauvegardes/restauration disponibles (`npm run db:backup` / `db:restore`, voir plus haut).

### Onglet Prêts (sorties et entrées d'inventaire)

L'onglet **Prêts** sert de guichet : en **Sortie**, on choisit une personne (groupe → tranche d'âge → nom) puis on lui assigne des pièces disponibles, et ses prêts en cours s'affichent juste au-dessus pour pouvoir les rendre ; en **Entrée**, la liste de tous les prêts en cours (filtrable par personne, costume ou référence) permet d'enregistrer chaque retour d'un clic. Ce sont les mêmes prêts que partout ailleurs : ils apparaissent aussitôt dans l'onglet Emprunts, la fiche de la personne et la fiche du costume. Les comptes en lecture seule ne voient que la liste des prêts en cours.

### Suivi des emprunts par personne

L'onglet **Emprunts** permet de rechercher une personne par son nom et de voir instantanément les pièces qui lui ont été confiées : les prêts en cours d'abord, puis l'historique de ses prêts déjà rendus (avec les dates).

Chaque pièce est unique et peut être empruntée indépendamment : pour un article possédé en plusieurs exemplaires (ex. 10 « Chapeau en paille »), plusieurs personnes différentes peuvent chacune en emprunter un en même temps. La fiche d'un article affiche la quantité **disponible** (celle actuellement en inventaire, distincte de la quantité totale possédée) ainsi que la liste des personnes l'ayant actuellement emprunté ; un bouton « Prêter une pièce » ouvre un nouvel emprunt tant qu'il reste au moins un exemplaire disponible, et chaque emprunt se rend individuellement. La quantité totale d'un article ne peut pas être réduite en dessous du nombre de pièces actuellement empruntées.

### Mode hors-ligne

L'application reste utilisable sans connexion, dans une limite volontaire (priorité à l'intégrité des données sur la complétude) :
- **Consultation** : l'inventaire déjà chargé (liste, fiches, catégories, tableau de bord) reste accessible hors-ligne, y compris après un rechargement complet de la page — le cache des données (TanStack Query persisté) et l'appli elle-même (service worker) survivent à la coupure.
- **Ajuster le stock (+1/-1) et marquer un prêt/retour** fonctionnent hors-ligne : l'action s'applique immédiatement à l'écran et part dans une file d'attente (bandeau « 📴 Hors ligne » avec le nombre d'actions en attente), synchronisée automatiquement au retour du réseau.
- **Créer/modifier/supprimer un vêtement, gérer les catégories/personnes/utilisateurs, importer un CSV** restent indisponibles hors-ligne (boutons désactivés avec message explicite) : ces opérations touchent à des données partagées (référence, taxonomies) trop risquées à mettre en file sans confirmation serveur.

L'inventaire est commun à tous les comptes : chaque bénévole se connecte avec son propre identifiant et voit le même inventaire ; seul un compte est administrateur (gestion des utilisateurs). Photos et scan de codes-barres/QR sont explicitement hors périmètre.
