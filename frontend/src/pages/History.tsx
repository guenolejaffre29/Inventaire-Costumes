import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listActivityLog } from "../api/activity";
import { Button, Card, EmptyState, Spinner } from "../components/ui";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

const ACTION_ICON: Record<string, string> = { create: "➕", update: "✏️", delete: "🗑️" };

/** Les prêts ont leur propre icône : sortie (📤) et retour (📥) se repèrent d'un coup d'œil. */
function iconFor(entry: { entityType: string; action: string }): string {
  if (entry.entityType === "loan") return entry.action === "create" ? "📤" : "📥";
  return ACTION_ICON[entry.action] ?? "•";
}

export default function History() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["activity-log", page],
    queryFn: () => listActivityLog(page),
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Historique</h1>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {data && data.entries.length === 0 && (
        <EmptyState icon="📜" title="Aucune activité enregistrée" description="Les actions effectuées sur l'inventaire apparaîtront ici." />
      )}

      {data && data.entries.length > 0 && (
        <Card className="p-2">
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {data.entries.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span aria-hidden>{iconFor(entry)}</span>
                <span className="flex-1">{entry.summary}</span>
                <span className="text-xs text-gray-400 shrink-0">{formatDateTime(entry.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {data && data.total > data.pageSize && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ← Précédent
          </Button>
          <span className="text-sm text-gray-500 dark:text-gray-400">Page {page}</span>
          <Button
            variant="secondary"
            disabled={page * data.pageSize >= data.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Suivant →
          </Button>
        </div>
      )}
    </div>
  );
}
