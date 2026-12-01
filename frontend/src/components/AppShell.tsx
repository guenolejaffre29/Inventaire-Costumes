import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useOffline } from "../context/OfflineContext";
import { useDarkMode } from "../hooks/useDarkMode";

const NAV_ITEMS = [
  { to: "/", label: "Tableau de bord", icon: "🏠", end: true },
  { to: "/clothes", label: "Costumes", icon: "👕" },
  { to: "/prets", label: "Prêts", icon: "🔁" },
  { to: "/personnes", label: "Personnes", icon: "👥" },
  { to: "/mode-inventaire", label: "Mode inventaire", icon: "📋" },
  { to: "/valeur-par-categorie", label: "Valeur", icon: "💰" },
  { to: "/history", label: "Historique", icon: "📜" },
  { to: "/settings", label: "Paramètres", icon: "⚙️" },
];

function linkClasses(isActive: boolean): string {
  return [
    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
    isActive
      ? "bg-brand-600 text-white"
      : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
  ].join(" ");
}

function OfflineBanner() {
  const { isOnline, queue } = useOffline();
  if (isOnline && queue.length === 0) return null;

  return (
    <div
      className={`text-center text-sm font-medium px-4 py-2 ${
        isOnline ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" : "bg-gray-800 text-white dark:bg-gray-100 dark:text-gray-900"
      }`}
    >
      {isOnline
        ? `🔄 Synchronisation de ${queue.length} action(s) en attente…`
        : `📴 Hors ligne — vous consultez les dernières données synchronisées${
            queue.length > 0 ? ` (${queue.length} action(s) en attente d'envoi)` : ""
          }`}
    </div>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const [isDark, setIsDark] = useDarkMode();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Referme le menu après une navigation (y compris via les boutons précédent/suivant).
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <div className="min-h-screen flex flex-col md:h-screen md:overflow-hidden">
      <OfflineBanner />
      <div className="flex-1 flex flex-col md:flex-row md:min-h-0">
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:overflow-y-auto md:flex-col md:border-r md:border-gray-200 md:dark:border-gray-800 md:p-4 md:gap-6">
        <div className="flex items-center gap-2 px-2">
          <span className="text-2xl">👕</span>
          <span className="font-semibold text-lg">Inventaire</span>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => linkClasses(isActive)}>
              <span aria-hidden>{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-2 px-2 text-sm">
          <div className="text-gray-500 dark:text-gray-400 truncate">{user?.displayName}</div>
          <button
            type="button"
            onClick={() => setIsDark(!isDark)}
            className="text-left text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
          >
            {isDark ? "☀️ Mode clair" : "🌙 Mode sombre"}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="text-left text-red-600 hover:text-red-700 dark:text-red-400"
          >
            Se déconnecter
          </button>
        </div>
      </aside>

      <header className="md:hidden flex items-center justify-between border-b border-gray-200 dark:border-gray-800 px-4 py-3 sticky top-0 bg-gray-50/90 dark:bg-gray-950/90 backdrop-blur z-10">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Ouvrir le menu"
            aria-expanded={menuOpen}
            className="text-xl leading-none rounded-lg px-2 py-1 -ml-2 text-gray-700 hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            ☰
          </button>
          <span className="flex items-center gap-2 font-semibold">
            <span className="text-xl" aria-hidden>
              👕
            </span>
            Inventaire
          </span>
        </div>
        <button type="button" onClick={() => setIsDark(!isDark)} aria-label="Basculer le thème" className="text-xl">
          {isDark ? "☀️" : "🌙"}
        </button>
      </header>

      {menuOpen && (
        <div className="md:hidden fixed inset-0 z-30">
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 w-full h-full bg-black/40"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] flex flex-col gap-6 overflow-y-auto border-r border-gray-200 bg-white p-4 shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between px-2">
              <span className="flex items-center gap-2 font-semibold text-lg">
                <span className="text-2xl" aria-hidden>
                  👕
                </span>
                Inventaire
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Fermer le menu"
                className="text-xl leading-none rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
              >
                ✕
              </button>
            </div>
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => linkClasses(isActive)}>
                  <span aria-hidden>{item.icon}</span>
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-auto flex flex-col gap-3 px-2 text-sm">
              <div className="text-gray-500 dark:text-gray-400 truncate">{user?.displayName}</div>
              <button
                type="button"
                onClick={() => void logout()}
                className="text-left text-red-600 hover:text-red-700 dark:text-red-400"
              >
                Se déconnecter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sur ordinateur, seul ce conteneur défile : le menu latéral reste fixe. */}
      <div className="flex-1 md:min-h-0 md:overflow-y-auto">
        <main className="p-4 md:p-8 max-w-6xl mx-auto w-full">
          <Outlet />
        </main>
      </div>
      </div>
    </div>
  );
}
