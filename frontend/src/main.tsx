import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { UpdatePrompt } from "./components/UpdatePrompt";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { OfflineProvider } from "./context/OfflineContext";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      // Sert les données en cache immédiatement si hors-ligne, au lieu d'afficher une erreur :
      // c'est ce qui permet de consulter l'inventaire déjà chargé sans réseau.
      networkMode: "offlineFirst",
      gcTime: 1000 * 60 * 60 * 24 * 7, // 7 jours : durée de vie du cache persistant hors-ligne
    },
    mutations: {
      networkMode: "offlineFirst",
    },
  },
});

const persister = createSyncStoragePersister({
  storage: window.localStorage,
  key: "inventory-query-cache-v1",
});

// Identifie la forme des données mises en cache. À incrémenter dès qu'une réponse d'API change
// de structure : sinon le cache persistant d'une version précédente est réhydraté tel quel et
// le rendu échoue sur des champs absents (vécu lors du passage aux emprunts multiples, où les
// articles en cache n'avaient ni `activeLoans` ni `availableQuantity`).
const CACHE_BUSTER = "3-prets-par-personne";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister,
          maxAge: 1000 * 60 * 60 * 24 * 7,
          buster: CACHE_BUSTER,
          // L'état d'installation ne doit jamais être servi depuis le cache : il change une
          // seule fois dans la vie du déploiement, et une réponse périmée enverrait
          // indéfiniment vers un écran de configuration que le serveur refuse désormais.
          dehydrateOptions: { shouldDehydrateQuery: (query) => query.queryKey[0] !== "setup" },
        }}
      >
        <BrowserRouter>
          <AuthProvider>
            <ToastProvider>
              <OfflineProvider>
                <App />
                <UpdatePrompt />
              </OfflineProvider>
            </ToastProvider>
          </AuthProvider>
        </BrowserRouter>
      </PersistQueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
