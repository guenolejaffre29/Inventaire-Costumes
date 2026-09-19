import { useEffect } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Button } from "./ui";

/** Toutes les heures : une mise à jour publiée est proposée sans attendre un redémarrage. */
const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Propose une nouvelle version dès qu'elle est déployée, sans jamais l'imposer : le service
 * worker reste en attente tant que la personne n'a pas accepté. Elle peut donc finir sa saisie
 * en cours, et une équipe n'est pas interrompue en pleine préparation de spectacle.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        // Inutile d'interroger le serveur si l'appareil est hors ligne.
        if (navigator.onLine) void registration.update();
      };
      const timer = setInterval(check, CHECK_INTERVAL_MS);
      // Au retour en ligne, on vérifie aussi : l'appareil a pu rester éteint plusieurs jours.
      window.addEventListener("online", check);
      return () => {
        clearInterval(timer);
        window.removeEventListener("online", check);
      };
    },
  });

  // Une mise à jour acceptée sur un onglet doit rafraîchir les autres onglets ouverts.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onControllerChange = () => window.location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:w-96 z-50 rounded-xl border border-gray-200 bg-white p-4 shadow-lg dark:border-gray-700 dark:bg-gray-900 flex flex-col gap-3"
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl shrink-0" aria-hidden>
          ⬆️
        </span>
        <div>
          <p className="font-medium text-sm">Une nouvelle version est disponible</p>
          <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
            L'application se rechargera pour l'installer. Terminez votre saisie en cours avant
            d'accepter — vos actions déjà enregistrées ne risquent rien.
          </p>
        </div>
      </div>
      <div className="flex gap-2 justify-end">
        <Button variant="ghost" className="text-xs px-3 py-1.5" onClick={() => setNeedRefresh(false)}>
          Plus tard
        </Button>
        <Button className="text-xs px-3 py-1.5" onClick={() => void updateServiceWorker(true)}>
          Mettre à jour
        </Button>
      </div>
    </div>
  );
}
