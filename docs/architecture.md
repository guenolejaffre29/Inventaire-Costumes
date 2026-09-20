# Architecture

## Vue d'ensemble

```
Navigateur (PWA responsive)
        │ HTTPS
        ▼
Caddy (reverse proxy + TLS automatique + fichiers statiques du frontend)
        │
        ▼
API Backend (Fastify / TypeScript)
  - Sessions (cookie httpOnly)
  - Validation (Zod)
  - Rôles (superadmin / admin / membre)
        │
        ▼
   PostgreSQL
```

Un seul backend, une seule base de données : pas de microservices, non justifiés à cette échelle (comptes créés manuellement, usage multi-appareils d'un même foyer/petite équipe). Pas de stockage de fichiers : l'identification des articles repose uniquement sur leur référence interne, il n'y a ni photo ni code-barres/QR à gérer.

## Choix techniques

| Domaine | Choix | Pourquoi |
|---|---|---|
| Frontend | React + TypeScript + Vite, PWA (`vite-plugin-pwa`), Tailwind CSS | Écosystème PWA mature, bonne compatibilité mobile/desktop |
| Données serveur | TanStack Query, cache persisté (localStorage) + file d'actions en attente maison | Cache/invalidation sans état global manuel ; la persistance + la file permettent la consultation et les actions de stock/prêt hors-ligne (voir README « Mode hors-ligne ») |
| Backend | Node.js + TypeScript + Fastify | Validation de schéma intégrée, architecture à plugins qui structure naturellement le code en modules |
| ORM | Prisma | Migrations typées, cohérence garantie entre schéma et code |
| Base de données | PostgreSQL | Contraintes riches, recherche textuelle (`ILIKE`/`pg_trgm`), hébergeurs gratuits disponibles |
| Authentification | Sessions serveur (table `sessions` + cookie httpOnly signé) + codes de connexion à usage unique | Révocation immédiate possible (déconnexion, désactivation de compte) — plus difficile à obtenir avec un JWT stateless ; les codes évitent de faire transiter un mot de passe en clair entre l'admin et l'utilisateur |
| Mots de passe | Argon2id (`@node-rs/argon2`) | Algorithme de hachage recommandé par l'OWASP |
| Déploiement | Docker Compose (Postgres + backend + Caddy) pour un vrai déploiement ; `./start-local.sh` (PostgreSQL embarqué, sans Docker) pour un usage local | HTTPS automatique et portable sur tout VPS pour le premier ; zéro installation système pour le second |

## Schéma de base de données

**L'inventaire est commun à l'association** : tout compte connecté voit et modifie les mêmes costumes, catégories, personnes et emprunts. Les tables métier conservent un `user_id`, mais il n'indique plus que **l'auteur** de la ligne (utile pour le journal d'activité) — il ne filtre plus les lectures. Ce `user_id` est **nullable, en `ON DELETE SET NULL`** : supprimer un compte détache ses lignes sans jamais les effacer, sinon la suppression d'un administrateur emporterait tout l'inventaire qu'il a saisi. Seules les tables réellement liées au compte (`sessions`, `connection_codes`) restent en `CASCADE`. Les contraintes d'unicité (référence d'un costume, nom d'une personne, d'un état ou d'une catégorie) valent donc pour toute l'installation.

Le rôle (`superadmin` / `admin` / `member` / `editor` / `viewer`) reste la seule frontière de droits. Un administrateur gère l'inventaire et les comptes membres/modificateurs/lecteurs ; le **superadmin** — compte unique, garanti par l'index partiel `users_single_superadmin` — est seul habilité à gérer les comptes administrateurs, et son propre compte n'est ni supprimable, ni désactivable, ni déclassable. Le rôle n'est pas attribuable via l'API : il est posé par la migration sur le compte le plus ancien.

`editor` (« modificateur ») et `viewer` (« lecteur ») affinent `member` sur deux axes indépendants, testés par deux décorateurs Fastify appliqués aux routes mutantes concernées (jamais aux `GET`, ouverts à tout compte authentifié) :
- `requireInventoryWrite` (`canWriteInventory`) : bloque uniquement `viewer`. Costumes, personnes et emprunts.
- `requireTaxonomyWrite` (`canManageTaxonomy`) : bloque `viewer` et `editor`. Catégories, emplacements, états — la structure de l'inventaire, pas son contenu.

Côté frontend, les mêmes deux prédicats (dupliqués dans `api/types.ts`, comme `isAdminRole`) conditionnent l'affichage des boutons d'action ; les pages elles-mêmes restent visibles à tous les rôles (y compris Catégories/Emplacements en lecture seule pour editor/viewer), la sécurité réelle étant côté serveur.

Voir [backend/prisma/schema.prisma](../backend/prisma/schema.prisma) pour la définition exacte (source de vérité). Tables principales :

- **users** — comptes, rôle (`superadmin`/`admin`/`member`), mot de passe haché, `activated_at` (`null` tant que le compte n'a pas été activé via un code), `tutorial_seen_at` (`null` tant que le guide de démarrage n'a pas été vu ou passé)
- **sessions** — sessions actives, révocables individuellement
- **connection_codes** — codes de connexion à usage unique (activation initiale ou réinitialisation), hachés comme un mot de passe, expirant après 48h
- **login_attempts** — journal des tentatives de connexion (verrouillage après 5 échecs / 15 min)
- **categories**, **locations** — arborescences auto-référencées (`parent_id`), réordonnables
- **conditions** — liste plate réordonnable (les marques ont été retirées du périmètre)
- **clothing_items** — l'article central : référence (générée à partir du nom si absente, sinon choisie librement — unique dans tout l'inventaire, modifiable ensuite), quantité totale possédée, valeur estimée **par pièce** (la valeur totale, dérivée, vaut `valeur_estimee × quantité`). La disponibilité (quantité actuellement en inventaire) et les emprunteurs en cours sont dérivés de `loans`, pas stockés sur l'article
- **inventory_movements** — chaque variation de quantité, avec motif
- **loans** — chaque emprunt d'une pièce (`clothing_item_id`, `person_id`, `lent_at`, `returned_at` nullable) ; plusieurs prêts peuvent être ouverts simultanément sur un même article (jusqu'à sa quantité totale), un par personne. Source de vérité de la disponibilité et recherchable par personne via l'onglet Emprunts
- **activity_log** — journal des actions (créations/modifications/suppressions)

## Valeur par catégorie

`GET /api/categories/values` agrège `estimatedValue × quantity` par catégorie, calculé en mémoire (les ~500 lignes de l'inventaire tiennent largement en une requête, pas besoin de SQL agrégé pour cette échelle). Chaque catégorie porte une valeur **directe** (articles qui lui sont rattachés) et une valeur **cumulée** (directe + celle de toutes ses sous-catégories, calculée récursivement) : les catégories racines type « Garçons » ne portent généralement aucun article en direct — les pièces sont sur les sous-catégories — donc seule la valeur cumulée y est parlante. Un compartiment séparé couvre les articles sans catégorie.

## Servir le frontend depuis l'API

Deux modes de déploiement coexistent, sans configuration à basculer :

- **Docker Compose** (VPS) : Caddy sert les fichiers du frontend et relaie `/api` vers le backend. L'image du backend ne contient pas `frontend/dist`, donc `plugins/static-frontend` ne trouve rien et reste inactif.
- **Hébergeur à service unique** (Railway, Render) : le frontend est construit à côté du backend, `plugins/static-frontend` le détecte et le sert. Une seule origine, donc le cookie `SameSite=Lax` fonctionne sans configuration CORS.

Le repli monopage (toute URL inconnue renvoie `index.html`) passe par l'unique gestionnaire de route inconnue de `plugins/error-handler`, qui délègue au décorateur `serveSpaFallback` quand il existe. `/api` en est explicitement exclu : une route d'API inexistante doit rester un 404 JSON, jamais du HTML (vérifié par `tests/http.test.ts`).

## Premier lancement et mises à jour

`/api/setup` est le seul point d'entrée non authentifié qui écrit en base. Il ne répond que tant que la table `users` est vide et se referme définitivement ensuite, la vérification étant refaite **à l'intérieur** de la transaction de création pour que deux appels simultanés ne puissent pas produire deux comptes fondateurs. Il crée le superadministrateur et, au choix, importe l'inventaire livré (`prisma/seed-data/inventaire-initial.json`) ou amorce des taxonomies par défaut. Ce fichier ne contient aucun compte ni empreinte de mot de passe : l'auteur de chaque ligne est réattribué au compte fondateur à l'import.

Sans autre protection, cette course est gagnée par quiconque ouvre l'URL en premier. `SETUP_TOKEN` (variable d'environnement optionnelle, lue directement dans `process.env` plutôt que via le `env` validé au démarrage, pour rester ajoutable/retirable sans redéploiement d'autre chose) verrouille le formulaire derrière un code comparé en temps constant (`node:crypto` `timingSafeEqual`). `GET /api/setup/status` annonce `requiresToken` sans jamais révéler le code.

Une installation = une base de données = un inventaire, sans multi-tenance interne : `frontend/src/pages/NewInventory.tsx` (route `/nouvel-inventaire`, lien depuis l'écran de connexion) explique qu'un inventaire séparé demande un nouveau déploiement, et redirige directement vers `/setup` si l'installation courante est elle-même celle qui est vierge.

Le service worker est en `registerType: "prompt"` et non `autoUpdate` : une version déployée n'est jamais appliquée sans accord. Elle reste en attente et l'application propose la mise à jour, ce qui évite d'interrompre une saisie ou une préparation de spectacle.

## Authentification et codes de connexion

Les comptes sont créés par un administrateur (pas d'auto-inscription). Aucun mot de passe ne circule jamais en clair entre l'admin et l'utilisateur : à la création d'un compte, l'admin obtient un **code de connexion** à usage unique (14 caractères, haché en base comme un mot de passe, valable 48h) qu'il transmet à la personne concernée par un canal de son choix. Celle-ci l'utilise sur `/activate` (email + code + nouveau mot de passe) pour activer son compte. Le même mécanisme sert à réinitialiser un mot de passe oublié : l'admin régénère un code depuis **Paramètres → Utilisateurs**, ce qui invalide immédiatement l'ancien mot de passe et toutes les sessions actives.

Flux de connexion : email + mot de passe → vérification Argon2id → (compte non activé ⇒ message explicite invitant à utiliser le code) → création d'une ligne `sessions` → cookie `httpOnly; Secure (prod); SameSite=Lax`. Chaque requête protégée revérifie la session en base (pas de confiance aveugle dans le cookie), ce qui permet une révocation immédiate. Protection anti-brute-force par compte (5 échecs / 15 min) et limite globale par IP.

## Sécurité

- Mots de passe et codes de connexion : Argon2id, jamais stockés ni journalisés en clair
- Injections SQL : impossible par construction (Prisma paramètre toutes les requêtes)
- XSS : React échappe le rendu par défaut ; `Content-Security-Policy` stricte via `@fastify/helmet`
- CSRF : cookie `SameSite=Lax` + en-tête personnalisé obligatoire sur toute requête mutante (infranchissable par un simple formulaire cross-site)
- Inventaire commun à tous les comptes, hiérarchie superadmin/admin/membre pour la gestion des comptes, et droits editor/viewer sur l'inventaire : testé explicitement (voir `backend/tests/permissions.test.ts`, `superadmin.test.ts`, `user-deletion.test.ts` et `roles.test.ts`)
- Secrets : toujours via variables d'environnement, jamais dans le code (`.env` ignoré par Git)
- Dépendances : Fastify maintenu à jour (v5) pour rester sans CVE connue côté production (`npm audit --omit=dev`) ; en local, l'API n'écoute que sur `127.0.0.1` par défaut (pas d'exposition réseau non nécessaire), Docker force `0.0.0.0` uniquement à l'intérieur du réseau interne du conteneur

## Feuille de route technique

Voir [README.md](../README.md#feuille-de-route). Import/export CSV, statistiques avancées (évolution 12 mois), mode hors-ligne et suivi des emprunts par personne sont livrés. L'inventaire est partagé entre tous les comptes : chaque bénévole a son propre identifiant, plusieurs comptes peuvent être administrateurs, et un seul — le compte fondateur — est superadministrateur. Photos et codes-barres/QR sont explicitement exclus du périmètre.
