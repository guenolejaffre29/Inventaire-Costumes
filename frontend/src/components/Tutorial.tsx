import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { isAdminRole, type UserRole } from "../api/types";
import { Button } from "./ui";

interface Step {
  icon: string;
  title: string;
  body: string[];
  /** Lien facultatif pour aller voir l'écran décrit, une fois le guide terminé. */
  to?: { path: string; label: string };
  /** Étape réservée aux administrateurs (et au superadmin). */
  adminOnly?: boolean;
}

const STEPS: Step[] = [
  {
    icon: "👋",
    title: "Bienvenue dans l'inventaire",
    body: [
      "Cette application gère les costumes de l'association : ce que vous possédez, où c'est rangé, et qui a quoi en ce moment.",
      "L'inventaire est commun : tout le monde voit et modifie les mêmes données, chacun avec son propre identifiant.",
      "Ce guide fait le tour des écrans en moins de deux minutes. Vous pourrez le relancer depuis les Paramètres.",
    ],
  },
  {
    icon: "🏠",
    title: "Tableau de bord",
    body: [
      "L'écran d'accueil résume l'inventaire : nombre de costumes, quantité totale, catégories et articles à réparer.",
      "Il vous propose aussi de reprendre les dernières fiches consultées, et affiche les derniers mouvements de stock.",
    ],
    to: { path: "/", label: "Voir le tableau de bord" },
  },
  {
    icon: "👕",
    title: "Costumes",
    body: [
      "La liste complète de l'inventaire. La recherche porte sur le nom, la référence ou la couleur ; les filtres affinent par catégorie, emplacement, état ou disponibilité.",
      "« + Ajouter » crée une pièce — sa référence est générée automatiquement à partir de son nom.",
      "Les boutons CSV permettent d'exporter l'inventaire vers un tableur, ou d'en réimporter un.",
    ],
    to: { path: "/clothes", label: "Voir les costumes" },
  },
  {
    icon: "🧵",
    title: "La fiche d'un costume",
    body: [
      "En cliquant sur un costume, vous voyez sa fiche : ses caractéristiques, son stock total, et sa disponibilité.",
      "« Disponible : 8/10 » signifie que vous possédez 10 pièces et que 8 sont présentes — les 2 autres sont prêtées.",
      "Les boutons −1 / +1 corrigent le stock total (perte, achat) ; chaque changement est tracé dans l'historique des mouvements.",
    ],
  },
  {
    icon: "👥",
    title: "Personnes",
    body: [
      "Le répertoire des personnes à qui vous prêtez : Danseurs et Sonneurs (chacun réparti en Enfants, Ados, Adultes) et Autres.",
      "Créer les fiches ici évite les doublons : un même nom ne peut pas être saisi deux fois, même écrit différemment.",
      "Cliquer sur un nom ouvre directement ses emprunts.",
    ],
    to: { path: "/personnes", label: "Voir les personnes" },
  },
  {
    icon: "🧾",
    title: "Prêter et rendre une pièce",
    body: [
      "Depuis la fiche d'un costume, « Prêter une pièce » vous fait choisir le groupe, puis la tranche d'âge, puis la personne.",
      "Plusieurs personnes peuvent emprunter le même costume en même temps, tant qu'il reste des pièces disponibles.",
      "Chaque prêt se rend individuellement, avec « Marquer comme rendu » en face du nom concerné.",
    ],
  },
  {
    icon: "🧾",
    title: "Emprunts",
    body: [
      "Cet onglet liste, par ordre alphabétique, toutes les personnes ayant au moins une pièce en ce moment, avec le nombre de pièces.",
      "Cliquez sur quelqu'un pour voir ce qu'il détient, puis son historique de retours.",
      "La recherche sert à retrouver une personne qui a déjà tout rendu.",
    ],
    to: { path: "/emprunts", label: "Voir les emprunts" },
  },
  {
    icon: "🗃️",
    title: "Par catégorie",
    body: [
      "Pour préparer un spectacle, choisissez une catégorie et obtenez d'un coup toutes ses pièces sous forme de tableau.",
      "Depuis une fiche ouverte ainsi, le bouton de retour vous ramène exactement à cette catégorie.",
    ],
    to: { path: "/par-categorie", label: "Voir par catégorie" },
  },
  {
    icon: "📂",
    title: "Catégories et Emplacements",
    body: [
      "Ces deux onglets organisent l'inventaire. Les catégories décrivent la nature des pièces, les emplacements disent où elles sont rangées.",
      "Les deux acceptent des sous-niveaux (par exemple Costumes bretons → Coiffes) et se réordonnent.",
    ],
    to: { path: "/categories", label: "Voir les catégories" },
  },
  {
    icon: "📜",
    title: "Historique",
    body: [
      "Le journal de ce qui a été fait dans l'application : créations, modifications et suppressions, avec leur auteur et la date.",
      "Utile pour comprendre un changement inattendu quand plusieurs personnes utilisent l'inventaire.",
    ],
    to: { path: "/history", label: "Voir l'historique" },
  },
  {
    icon: "⚙️",
    title: "Paramètres",
    body: [
      "Vous y changez votre mot de passe et gérez la liste des états (Neuf, Bon état, À réparer…).",
      "C'est aussi là que vous pourrez relancer ce guide à tout moment.",
    ],
    to: { path: "/settings", label: "Voir les paramètres" },
  },
  {
    icon: "🔑",
    title: "Gérer les comptes",
    adminOnly: true,
    body: [
      "En tant qu'administrateur, l'onglet Utilisateurs des Paramètres vous permet de créer un compte pour chaque bénévole, avec le rôle adapté : lecteur (consultation seule), modificateur (gère costumes, personnes et emprunts au quotidien), membre (accès complet à l'inventaire) ou administrateur.",
      "La création affiche un code de connexion à usage unique, valable 48 h, que la personne utilise pour choisir son mot de passe. Aucun mot de passe ne circule jamais entre vous.",
      "Le même mécanisme réinitialise un mot de passe oublié.",
      "Un compte peut être désactivé (réactivable) ou supprimé définitivement. Dans les deux cas ce que la personne a saisi reste dans l'inventaire : seul le nom de l'auteur disparaît.",
      "Les comptes administrateurs, eux, ne sont gérés que par le superadministrateur — le compte fondateur, unique et non supprimable.",
    ],
  },
  {
    icon: "📱",
    title: "Sur téléphone et hors connexion",
    body: [
      "Sur mobile, le bouton ☰ en haut à gauche ouvre le menu de navigation.",
      "Sans réseau, vous pouvez continuer à consulter l'inventaire déjà chargé, ajuster un stock et enregistrer un prêt ou un retour : tout se synchronise au retour de la connexion.",
    ],
  },
  {
    icon: "✅",
    title: "C'est tout !",
    body: [
      "Vous avez fait le tour. Prenez le temps d'explorer : rien n'est définitif, et l'historique garde trace de tout.",
      "Pour revoir ce guide, rendez-vous dans Paramètres → Compte.",
    ],
  },
];

export function Tutorial({ role, onClose }: { role: UserRole; onClose: () => void }) {
  const steps = STEPS.filter((step) => !step.adminOnly || isAdminRole(role));
  const [index, setIndex] = useState(0);
  const step = steps[index]!;
  const isLast = index === steps.length - 1;

  // Mise à jour fonctionnelle : sans elle, plusieurs appuis rapides sur une flèche
  // partagent le même `index` capturé et n'avancent que d'un cran.
  useEffect(() => {
    const lastIndex = steps.length - 1;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setIndex((i) => Math.min(i + 1, lastIndex));
      if (event.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [steps.length, onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button type="button" aria-label="Fermer le guide" onClick={onClose} className="absolute inset-0 bg-black/50" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Guide de démarrage — ${step.title}`}
        className="relative w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-gray-200 bg-white p-5 shadow-xl dark:border-gray-800 dark:bg-gray-900 flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-3xl shrink-0" aria-hidden>
              {step.icon}
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">{step.title}</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Étape {index + 1} sur {steps.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-sm text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white"
          >
            Passer
          </button>
        </div>

        <div className="flex gap-1" aria-hidden>
          {steps.map((_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full ${i <= index ? "bg-brand-600" : "bg-gray-200 dark:bg-gray-700"}`}
            />
          ))}
        </div>

        <div className="flex flex-col gap-2 text-sm text-gray-700 dark:text-gray-300">
          {step.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>

        {step.to && (
          <Link
            to={step.to.path}
            onClick={onClose}
            className="self-start text-sm text-brand-600 hover:underline"
          >
            {step.to.label} →
          </Link>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button variant="secondary" onClick={() => setIndex(index - 1)} disabled={index === 0}>
            Précédent
          </Button>
          {isLast ? (
            <Button onClick={onClose}>Commencer</Button>
          ) : (
            <Button onClick={() => setIndex(index + 1)}>Suivant</Button>
          )}
        </div>
      </div>
    </div>
  );
}
