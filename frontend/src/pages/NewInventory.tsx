import { useQuery } from "@tanstack/react-query";
import { Link, Navigate } from "react-router-dom";
import * as setupApi from "../api/setup";
import { Button, Card, Spinner } from "../components/ui";

/**
 * Point d'entrée pour démarrer un inventaire complètement séparé (une autre association, un
 * autre client). Une installation = une base de données = un inventaire : il n'y a pas de mode
 * « second inventaire » à l'intérieur de celle-ci, ni de bascule automatique entre bases.
 *
 * - Si CETTE installation est elle-même vierge, ce nouvel inventaire, c'est elle : direction
 *   l'écran de configuration habituel.
 * - Sinon (le cas courant, cette installation a déjà des données), il faut un nouveau
 *   déploiement avec sa propre base : cette page explique pourquoi et comment.
 */
export default function NewInventory() {
  const { data, isLoading } = useQuery({ queryKey: ["setup", "status"], queryFn: setupApi.fetchSetupStatus });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (data?.needsSetup) {
    return <Navigate to="/setup" replace />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-gray-950">
      <Card className="w-full max-w-xl p-6 flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="text-3xl">🆕</span>
          <h1 className="text-xl font-semibold">Démarrer un nouvel inventaire</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Cette installation contient déjà un inventaire. Un inventaire séparé — pour une autre
            association ou un autre client — a besoin de sa propre base de données, donc d'un
            nouveau déploiement : les deux ne se mélangeront jamais.
          </p>
        </div>

        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 px-4 py-3">
          <p className="text-sm text-amber-800 dark:text-amber-300">
            ⚠️ La première personne à ouvrir l'adresse du nouveau déploiement et à remplir l'écran
            de configuration en devient le superadministrateur définitif. Faites cette étape
            vous-même, tout de suite après le déploiement, avant de communiquer le lien.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Sur un VPS OVH</h2>
          <ol className="text-sm text-gray-700 dark:text-gray-300 flex flex-col gap-2 list-decimal list-inside">
            <li>
              Commandez un <strong>nouveau VPS</strong> (Ubuntu) dans l'espace client OVH et installez
              Docker dessus. N'utilisez pas le VPS de l'inventaire actuel : les deux se disputeraient
              les ports 80 et 443.
            </li>
            <li>
              Choisissez un <strong>nouveau nom de domaine</strong>, différent de celui de
              l'inventaire actuel. Dans <strong>Domaines → Zone DNS</strong>, faites-le pointer
              (enregistrement <code>A</code>) vers l'adresse IP du nouveau VPS.
            </li>
            <li>
              Sur le VPS : clonez le dépôt, puis <code>cp .env.example .env</code> et renseignez{" "}
              <code>POSTGRES_PASSWORD</code> et <code>COOKIE_SECRET</code> (de nouvelles valeurs,{" "}
              <code>openssl rand -hex 32</code>), <code>DOMAIN</code> (le nom de domaine) et{" "}
              <code>PUBLIC_ORIGIN</code> (<code>https://</code> + ce domaine).
            </li>
            <li>
              Lancez <code>docker compose up -d --build</code> : Caddy obtient le certificat HTTPS tout
              seul.
            </li>
            <li>Ouvrez cette adresse immédiatement pour faire la configuration vous-même.</li>
          </ol>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Détail complet dans la section « 10. Déploiement » du README du projet.
          </p>
        </div>

        <Link to="/login">
          <Button variant="secondary" className="w-full">
            Retour à la connexion
          </Button>
        </Link>
      </Card>
    </div>
  );
}
