import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ChangeEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { importClothesCsv, listClothes, type ImportSummary } from "../api/clothes";
import { canWriteInventory } from "../api/types";
import { ClothingCard } from "../components/ClothingCard";
import { ClothingTable } from "../components/ClothingTable";
import { Button, Card, EmptyState, SelectField, Spinner, TextField } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useOffline } from "../context/OfflineContext";
import { useToast } from "../context/ToastContext";
import { useCategories, useConditions, useLocations } from "../hooks/useTaxonomies";
import { toUserMessage } from "../lib/errorMessage";
import { flattenTree } from "../lib/tree";

const PAGE_SIZE = 24;

function useFilters() {
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setParams(next, { replace: true });
  };
  return { params, get, set, setParams };
}

export default function Clothes() {
  const { params, get, set, setParams } = useFilters();
  // Ouverts d'office quand on arrive avec un filtre déjà posé (ex. depuis la page Valeur).
  const [showFilters, setShowFilters] = useState(() =>
    ["categoryId", "locationId", "conditionId", "status", "lowStock"].some((key) => params.get(key)),
  );
  const [importResult, setImportResult] = useState<ImportSummary | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();
  const { isOnline } = useOffline();
  const { user } = useAuth();
  const canEdit = canWriteInventory(user?.role);
  const { data: categoriesData } = useCategories();
  const { data: locationsData } = useLocations();
  const { data: conditionsData } = useConditions();

  const importMutation = useMutation({
    mutationFn: importClothesCsv,
    onSuccess: (summary) => {
      setImportResult(summary);
      queryClient.invalidateQueries({ queryKey: ["clothes"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["conditions"] });
      queryClient.invalidateQueries({ queryKey: ["locations"] });
      notifySuccess(`Import terminé : ${summary.created} créé(s), ${summary.updated} mis à jour.`);
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'importer ce fichier CSV.")),
  });

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        importMutation.mutate(reader.result);
      }
    };
    reader.readAsText(file, "utf-8");
  }

  const page = Number(params.get("page") ?? "1");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["clothes", params.toString()],
    queryFn: () =>
      listClothes({
        search: get("search") || undefined,
        categoryId: get("categoryId") || undefined,
        locationId: get("locationId") || undefined,
        conditionId: get("conditionId") || undefined,
        status: (get("status") as "available" | "lent") || undefined,
        lowStock: get("lowStock") === "true" || undefined,
        sortBy: (get("sortBy") as "name" | "createdAt" | "quantity" | "estimatedValue") || "createdAt",
        sortOrder: (get("sortOrder") as "asc" | "desc") || "desc",
        page,
        pageSize: PAGE_SIZE,
      }),
  });

  const categoryOptions = flattenTree(categoriesData?.categories ?? []);
  const locationOptions = flattenTree(locationsData?.locations ?? []);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold">Costumes</h1>
        <div className="flex flex-wrap gap-2">
          <a href="/api/clothes/export.csv" download>
            <Button variant="secondary">Exporter en CSV</Button>
          </a>
          {canEdit && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleFileSelected}
              />
              <Button
                variant="secondary"
                disabled={importMutation.isPending || !isOnline}
                title={!isOnline ? "Indisponible hors-ligne" : undefined}
                onClick={() => fileInputRef.current?.click()}
              >
                {importMutation.isPending ? "Import…" : "Importer un CSV"}
              </Button>
              <Link to={isOnline ? "/clothes/new" : "#"} aria-disabled={!isOnline}>
                <Button disabled={!isOnline} title={!isOnline ? "Indisponible hors-ligne" : undefined}>
                  + Ajouter
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {importResult && (
        <Card className="p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">
              Import terminé : {importResult.created} créé(s), {importResult.updated} mis à jour
              {importResult.errors.length > 0 && `, ${importResult.errors.length} ligne(s) ignorée(s)`}.
            </p>
            <Button variant="ghost" className="text-xs px-2 py-1" onClick={() => setImportResult(null)}>
              Fermer
            </Button>
          </div>
          {importResult.errors.length > 0 && (
            <ul className="text-xs text-amber-700 dark:text-amber-400 flex flex-col gap-0.5 max-h-40 overflow-y-auto">
              {importResult.errors.map((e, i) => (
                <li key={i}>
                  Ligne {e.row} : {e.message}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card className="p-4 flex flex-col gap-3">
        <div className="flex gap-2">
          <TextField
            label=""
            placeholder="Rechercher un costume (nom, référence…)"
            className="flex-1"
            value={get("search")}
            onChange={(e) => set("search", e.target.value)}
          />
          <Button variant="secondary" type="button" onClick={() => setShowFilters((v) => !v)}>
            Filtres {showFilters ? "▲" : "▼"}
          </Button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <SelectField label="Catégorie" value={get("categoryId")} onChange={(e) => set("categoryId", e.target.value)}>
              <option value="">Toutes</option>
              {categoryOptions.map(({ node, depth }) => (
                <option key={node.id} value={node.id}>
                  {"— ".repeat(depth)}
                  {node.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Emplacement" value={get("locationId")} onChange={(e) => set("locationId", e.target.value)}>
              <option value="">Tous</option>
              {locationOptions.map(({ node, depth }) => (
                <option key={node.id} value={node.id}>
                  {"— ".repeat(depth)}
                  {node.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="État" value={get("conditionId")} onChange={(e) => set("conditionId", e.target.value)}>
              <option value="">Tous</option>
              {conditionsData?.conditions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Statut" value={get("status")} onChange={(e) => set("status", e.target.value)}>
              <option value="">Tous</option>
              <option value="available">Au moins une pièce disponible</option>
              <option value="lent">Au moins une pièce prêtée</option>
            </SelectField>
            <SelectField label="Stock" value={get("lowStock")} onChange={(e) => set("lowStock", e.target.value)}>
              <option value="">Tous</option>
              <option value="true">Stock bas (2 pièces ou moins)</option>
            </SelectField>
            <SelectField
              label="Trier par"
              value={`${get("sortBy") || "createdAt"}:${get("sortOrder") || "desc"}`}
              onChange={(e) => {
                const [sortBy, sortOrder] = e.target.value.split(":");
                const next = new URLSearchParams(params);
                next.set("sortBy", sortBy!);
                next.set("sortOrder", sortOrder!);
                setParams(next, { replace: true });
              }}
            >
              <option value="createdAt:desc">Plus récents</option>
              <option value="createdAt:asc">Plus anciens</option>
              <option value="name:asc">Nom (A→Z)</option>
              <option value="name:desc">Nom (Z→A)</option>
              <option value="quantity:asc">Quantité croissante</option>
              <option value="quantity:desc">Quantité décroissante</option>
              <option value="estimatedValue:desc">Valeur décroissante</option>
            </SelectField>
          </div>
        )}
      </Card>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {isError && <p className="text-red-600">Impossible de charger les costumes.</p>}

      {data && data.items.length === 0 && (
        <EmptyState
          icon="👕"
          title="Aucun costume trouvé"
          description="Essayez d'élargir vos filtres, ou ajoutez votre premier costume."
          action={
            canEdit && (
              <Link to="/clothes/new">
                <Button>Ajouter un costume</Button>
              </Link>
            )
          }
        />
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="hidden md:block">
            <Card className="p-4">
              <ClothingTable items={data.items} />
            </Card>
          </div>
          <div className="flex flex-col gap-2 md:hidden">
            {data.items.map((item) => (
              <ClothingCard key={item.id} item={item} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 py-2">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set("page", String(page - 1));
                  setParams(next);
                }}
              >
                ← Précédent
              </Button>
              <span className="text-sm text-gray-500 dark:text-gray-400">
                Page {page} / {totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set("page", String(page + 1));
                  setParams(next);
                }}
              >
                Suivant →
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
