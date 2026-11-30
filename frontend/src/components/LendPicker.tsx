import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createLoan, listClothes } from "../api/clothes";
import type { ClothingItem } from "../api/types";
import { useCategories } from "../hooks/useTaxonomies";
import { useOffline } from "../context/OfflineContext";
import { useToast } from "../context/ToastContext";
import { toUserMessage } from "../lib/errorMessage";
import { flattenTree } from "../lib/tree";
import { Badge, Button, Card, EmptyState, SelectField, Spinner, TextField } from "./ui";

const PAGE_SIZE = 12;

/**
 * Recherche de costumes à prêter, intégrée à l'onglet Prêts : on reste sur cette page plutôt
 * que d'aller chercher chaque pièce dans l'onglet Costumes.
 *
 * Le filtre serveur `status=available` ne garde que les articles ayant au moins une pièce en
 * rayon (un article dont 3 chapeaux sur 10 sont prêtés y figure), et la pagination se fait
 * côté serveur : tout l'inventaire est accessible, pas seulement les 100 premiers articles.
 */
export function LendPicker({ personId, personName }: { personId: string; personName: string }) {
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();
  const { isOnline, queueLend } = useOffline();
  const { data: categoriesData } = useCategories();
  const categoryOptions = flattenTree(categoriesData?.categories ?? []);

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["clothes", "lend-picker", search, categoryId, page],
    queryFn: () =>
      listClothes({
        search: search || undefined,
        categoryId: categoryId || undefined,
        status: "available",
        sortBy: "name",
        sortOrder: "asc",
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: (previous) => previous,
  });

  const pageItems = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["clothes"] });
    queryClient.invalidateQueries({ queryKey: ["loans"] });
    queryClient.invalidateQueries({ queryKey: ["people"] });
  };

  const lendMutation = useMutation({
    mutationFn: (itemId: string) => createLoan(itemId, personId),
    onSuccess: () => {
      invalidate();
      notifySuccess("Pièce prêtée.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de prêter cette pièce.")),
  });

  function handleLend(item: ClothingItem) {
    if (!isOnline) {
      queueLend(item, personId, personName);
      notifySuccess("Hors-ligne : prêt enregistré, sera synchronisé au retour du réseau.");
      return;
    }
    lendMutation.mutate(item.id);
  }

  return (
    <Card className="p-4 flex flex-col gap-3">
      <h3 className="font-semibold">Prêter une pièce à {personName}</h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <TextField
          label="Rechercher"
          placeholder="Nom ou référence…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <SelectField
          label="Catégorie"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Toutes</option>
          {categoryOptions.map(({ node, depth }) => (
            <option key={node.id} value={node.id}>
              {"— ".repeat(depth)}
              {node.name}
            </option>
          ))}
        </SelectField>
      </div>

      {isLoading && (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}

      {data && data.total === 0 && (
        <EmptyState icon="👕" title="Aucune pièce disponible" description="Essayez d'élargir la recherche." />
      )}

      {data && data.total > 0 && (
        <>
          <ul className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
            {pageItems.map((item) => (
              <li key={item.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">{item.name}</div>
                  <div className="text-gray-500 dark:text-gray-400 truncate">
                    {item.reference}
                    {item.category ? ` · ${item.category.name}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone="green">{item.availableQuantity} dispo.</Badge>
                  <Button
                    className="text-xs px-2 py-1"
                    onClick={() => handleLend(item)}
                    disabled={lendMutation.isPending}
                  >
                    Prêter
                  </Button>
                </div>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-1">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                ← Précédent
              </Button>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Page {page} / {totalPages}
              </span>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Suivant →
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
