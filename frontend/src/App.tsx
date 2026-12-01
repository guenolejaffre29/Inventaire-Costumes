import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { fetchSetupStatus } from "./api/setup";
import AppShell from "./components/AppShell";
import { Spinner } from "./components/ui";
import { useAuth } from "./context/AuthContext";
import { TutorialProvider } from "./context/TutorialContext";
import Login from "./pages/Login";
import Activate from "./pages/Activate";
import Setup from "./pages/Setup";
import NewInventory from "./pages/NewInventory";
import Dashboard from "./pages/Dashboard";
import Clothes from "./pages/Clothes";
import ClothingForm from "./pages/ClothingForm";
import ClothingDetail from "./pages/ClothingDetail";
import CategoryValues from "./pages/CategoryValues";
import LoanDesk from "./pages/LoanDesk";
import People from "./pages/People";
import History from "./pages/History";
import InventoryMode from "./pages/InventoryMode";
import Settings from "./pages/Settings";

function FullPageSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Spinner />
    </div>
  );
}

/** L'ancien onglet Emprunts est devenu la vue « Par personne » de Prêts : les anciens liens et
 * favoris (?personne=…, ?recherche=…) y mènent toujours. */
function LegacyLoansRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set("mode", "personnes");
  return <Navigate to={`/prets?${params}`} replace />;
}

function LegacyCategoryRedirect() {
  const location = useLocation();
  const categoryId = new URLSearchParams(location.search).get("categoryId");
  return <Navigate to={categoryId ? `/clothes?categoryId=${encodeURIComponent(categoryId)}` : "/clothes"} replace />;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullPageSpinner />;
  // On retient la page demandée : après connexion, on y revient au lieu du tableau de bord.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

// Pages accessibles même quand l'installation a besoin d'être configurée : /setup, bien sûr,
// mais aussi /nouvel-inventaire, qui explique comment démarrer un inventaire séparé et redirige
// elle-même vers /setup si CETTE installation est celle qui est vierge.
const SETUP_EXEMPT_PATHS = ["/setup", "/nouvel-inventaire"];

/**
 * Tant qu'aucun compte n'existe (déploiement neuf), toute l'application redirige vers la
 * première configuration.
 *
 * Ce statut est revérifié à chaque chargement et n'est jamais mis en cache durable : entre
 * deux visites, quelqu'un d'autre a pu configurer l'installation. Sans cela, un navigateur
 * ayant vu l'écran de configuration une fois continuerait d'y renvoyer indéfiniment, pour
 * finir sur un refus du serveur (« déjà configurée »).
 */
function SetupGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { data, isLoading } = useQuery({
    queryKey: ["setup", "status"],
    queryFn: fetchSetupStatus,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  if (isLoading) return <FullPageSpinner />;
  if (data?.needsSetup && !SETUP_EXEMPT_PATHS.includes(location.pathname)) return <Navigate to="/setup" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <SetupGate>
    <Routes>
      <Route path="/setup" element={<Setup />} />
      <Route path="/nouvel-inventaire" element={<NewInventory />} />
      <Route path="/login" element={<Login />} />
      <Route path="/activate" element={<Activate />} />
      <Route
        element={
          <RequireAuth>
            <TutorialProvider>
              <AppShell />
            </TutorialProvider>
          </RequireAuth>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/clothes" element={<Clothes />} />
        <Route path="/clothes/new" element={<ClothingForm />} />
        <Route path="/clothes/:id" element={<ClothingDetail />} />
        <Route path="/clothes/:id/edit" element={<ClothingForm />} />
        {/* Anciennes adresses : la structure vit désormais dans Paramètres, et « Par catégorie »
            est le filtre Catégorie de la liste des costumes. Les favoris continuent de marcher. */}
        <Route path="/categories" element={<Navigate to="/settings?onglet=categories" replace />} />
        <Route path="/locations" element={<Navigate to="/settings?onglet=emplacements" replace />} />
        <Route path="/par-categorie" element={<LegacyCategoryRedirect />} />
        <Route path="/valeur-par-categorie" element={<CategoryValues />} />
        <Route path="/prets" element={<LoanDesk />} />
        <Route path="/emprunts" element={<LegacyLoansRedirect />} />
        <Route path="/personnes" element={<People />} />
        <Route path="/mode-inventaire" element={<InventoryMode />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </SetupGate>
  );
}
