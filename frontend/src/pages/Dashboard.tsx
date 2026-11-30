import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { listInventoryMovements } from "../api/activity";
import { fetchDashboardStatistics } from "../api/dashboard";
import { Card, Spinner } from "../components/ui";
import { getRecentItems } from "../lib/recentItems";

const NAV_SHORTCUTS = [
  { to: "/clothes", label: "Costumes", icon: "👕" },
  { to: "/prets", label: "Prêts", icon: "🔁" },
  { to: "/personnes", label: "Personnes", icon: "👥" },
  { to: "/par-categorie", label: "Par catégorie", icon: "🗃️" },
  { to: "/history", label: "Historique", icon: "📜" },
];

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

function StatTile({ label, value, tone = "default" }: { label: string; value: string | number; tone?: "default" | "warning" }) {
  return (
    <Card className="p-4">
      <div className="text-sm text-gray-500 dark:text-gray-400">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${tone === "warning" ? "text-amber-600 dark:text-amber-400" : ""}`}>
        {value}
      </div>
    </Card>
  );
}

function RecentItemsCard() {
  // Lu une seule fois au montage : la liste ne bouge pas tant qu'on reste sur la page.
  const [recent] = useState(getRecentItems);

  return (
    <Card className="p-4 flex flex-col gap-3">
      <h2 className="font-semibold">Reprendre où vous en étiez</h2>

      {recent.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Les fiches costume que vous ouvrez apparaîtront ici pour y revenir en un clic.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
          {recent.map((item) => (
            <li key={item.id}>
              <Link
                to={`/clothes/${item.id}`}
                className="flex items-center justify-between gap-3 py-2 text-sm hover:text-brand-600"
              >
                <span className="min-w-0">
                  <span className="font-medium block truncate">{item.name}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{item.reference}</span>
                </span>
                <span className="text-xs text-gray-400 shrink-0">{formatDateTime(item.viewedAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {NAV_SHORTCUTS.map((shortcut) => (
          <Link
            key={shortcut.to}
            to={shortcut.to}
            className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          >
            <span aria-hidden>{shortcut.icon}</span> {shortcut.label}
          </Link>
        ))}
      </div>
    </Card>
  );
}

function RecentMovementsCard() {
  const { data, isLoading } = useQuery({
    queryKey: ["inventory-movements", 1],
    queryFn: () => listInventoryMovements(1),
  });

  const movements = data?.movements.slice(0, 8) ?? [];

  return (
    <Card className="p-4 flex flex-col gap-3">
      <h2 className="font-semibold">Derniers mouvements de stock</h2>

      {isLoading && (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}

      {data && movements.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Aucun mouvement enregistré pour l'instant : les ajouts et retraits de stock apparaîtront ici.
        </p>
      )}

      {movements.length > 0 && (
        <ul className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
          {movements.map((movement) => (
            <li key={movement.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                {movement.clothingItem ? (
                  <Link to={`/clothes/${movement.clothingItem.id}`} className="font-medium block truncate hover:text-brand-600">
                    {movement.clothingItem.name}
                  </Link>
                ) : (
                  <span className="font-medium block truncate text-gray-500 dark:text-gray-400">Costume supprimé</span>
                )}
                <span className="text-xs text-gray-500 dark:text-gray-400">{movement.reason ?? "Mouvement de stock"}</span>
              </span>
              <span className="text-right shrink-0">
                <span
                  className={`font-semibold ${movement.delta > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
                >
                  {movement.delta > 0 ? `+${movement.delta}` : movement.delta}
                </span>
                <span className="block text-xs text-gray-400">{formatDateTime(movement.createdAt)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function Dashboard() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["dashboard", "statistics"],
    queryFn: fetchDashboardStatistics,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (isError || !data) {
    return <p className="text-red-600">Impossible de charger le tableau de bord.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Tableau de bord</h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatTile label="Total costumes" value={data.totalItems} />
        <StatTile label="Quantité totale" value={data.totalQuantity} />
        <StatTile label="Catégories" value={data.totalCategories} />
        <StatTile label="Articles à réparer" value={data.itemsToRepair} tone={data.itemsToRepair > 0 ? "warning" : "default"} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <RecentItemsCard />
        <RecentMovementsCard />
      </div>
    </div>
  );
}
