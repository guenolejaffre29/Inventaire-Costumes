import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  abandonInventory,
  deleteInventoryCount,
  finishInventory,
  listInventoryRows,
  saveInventoryCount,
  type InventoryRow,
} from "../api/inventoryCounts";
import { canWriteInventory } from "../api/types";
import { Badge, Button, Card, ConfirmBar, EmptyState, SelectField, Spinner, TextField } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useOffline } from "../context/OfflineContext";
import { useToast } from "../context/ToastContext";
import { useCategories, useLocations } from "../hooks/useTaxonomies";
import { toUserMessage } from "../lib/errorMessage";
import { formatDateTime } from "../lib/format";
import { flattenTree } from "../lib/tree";

const QUERY_KEY = ["inventory-counts"];
/** Saisies pas encore validées : gardées sur l'appareil pour ne rien perdre en changeant d'onglet. */
const DRAFTS_KEY = "inventory-mode-drafts-v1";
const FILTERS_KEY = "inventory-mode-filters-v1";

type CountFilter = "" | "todo" | "done" | "diff";

interface Filters {
  search: string;
  categoryId: string;
  locationId: string;
  countStatus: CountFilter;
  lentOnly: boolean;
}

const EMPTY_FILTERS: Filters = { search: "", categoryId: "", locationId: "", countStatus: "", lentOnly: false };

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Stockage indisponible (navigation privée…) : la page fonctionne quand même.
  }
}

/** Ids d'un nœud et de tous ses descendants : filtrer sur « Coiffes » inclut ses sous-catégories. */
function withDescendants(rootId: string, nodes: { id: string; parentId: string | null }[]): Set<string> {
  const ids = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const node of nodes) {
      if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
        ids.add(node.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** « Maïwenn ×2, Yann » plutôt que « Maïwenn, Maïwenn, Yann ». */
function borrowersLabel(row: InventoryRow): string {
  const counts = new Map<string, number>();
  for (const loan of row.activeLoans) counts.set(loan.borrowerName, (counts.get(loan.borrowerName) ?? 0) + 1);
  return [...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(", ");
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export default function InventoryMode() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canEdit = canWriteInventory(user?.role);
  const { isOnline } = useOffline();
  const { notifySuccess, notifyError } = useToast();
  const { data: categoriesData } = useCategories();
  const { data: locationsData } = useLocations();

  const [filters, setFilters] = useState<Filters>(() => readStored(FILTERS_KEY, EMPTY_FILTERS));
  const [drafts, setDrafts] = useState<Record<string, string>>(() => readStored(DRAFTS_KEY, {}));
  const [confirming, setConfirming] = useState<"finish" | "abandon" | null>(null);

  useEffect(() => writeStored(FILTERS_KEY, filters), [filters]);
  useEffect(() => writeStored(DRAFTS_KEY, drafts), [drafts]);

  // Le nombre actuel doit suivre l'inventaire principal : rechargé à chaque arrivée sur
  // l'onglet, au retour sur la fenêtre, et régulièrement (autres appareils).
  const { data, isLoading, isError } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: listInventoryRows,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  const rows = useMemo(() => data?.items ?? [], [data]);

  function setFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function setDraft(id: string, value: string) {
    setDrafts((prev) => {
      const next = { ...prev };
      if (value === "") delete next[id];
      else next[id] = value;
      return next;
    });
  }

  const saveMutation = useMutation({
    mutationFn: ({ id, counted }: { id: string; counted: number }) => saveInventoryCount(id, counted),
    onSuccess: (result, { id }) => {
      queryClient.setQueryData<{ items: InventoryRow[] }>(QUERY_KEY, (prev) =>
        prev ? { items: prev.items.map((row) => (row.id === id ? { ...row, count: result.count } : row)) } : prev,
      );
      setDraft(id, "");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'enregistrer ce comptage.")),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => deleteInventoryCount(id),
    onSuccess: (_result, id) => {
      queryClient.setQueryData<{ items: InventoryRow[] }>(QUERY_KEY, (prev) =>
        prev ? { items: prev.items.map((row) => (row.id === id ? { ...row, count: null } : row)) } : prev,
      );
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'annuler ce comptage.")),
  });

  function invalidateInventory() {
    queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["clothes"] });
    queryClient.invalidateQueries({ queryKey: ["clothing"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["category-values"] });
    queryClient.invalidateQueries({ queryKey: ["activity"] });
    queryClient.invalidateQueries({ queryKey: ["activity-log"] });
    queryClient.invalidateQueries({ queryKey: ["inventory-movements"] });
  }

  const finishMutation = useMutation({
    mutationFn: finishInventory,
    onSuccess: (result) => {
      setConfirming(null);
      setDrafts({});
      invalidateInventory();
      notifySuccess(
        `Inventaire terminé : ${result.applied} article(s) compté(s), ${result.changed} quantité(s) corrigée(s).`,
      );
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'appliquer l'inventaire.")),
  });

  const abandonMutation = useMutation({
    mutationFn: abandonInventory,
    onSuccess: () => {
      setConfirming(null);
      setDrafts({});
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      notifySuccess("Comptages effacés. L'inventaire principal n'a pas été modifié.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'effacer les comptages.")),
  });

  const categoryOptions = flattenTree(categoriesData?.categories ?? []);
  const locationOptions = flattenTree(locationsData?.locations ?? []);

  const visibleRows = useMemo(() => {
    const term = normalize(filters.search.trim());
    const categoryIds = filters.categoryId
      ? withDescendants(filters.categoryId, categoriesData?.categories ?? [])
      : null;
    const locationIds = filters.locationId ? withDescendants(filters.locationId, locationsData?.locations ?? []) : null;
    return rows.filter((row) => {
      if (term && !normalize(`${row.name} ${row.reference}`).includes(term)) return false;
      if (categoryIds && !(row.categoryId && categoryIds.has(row.categoryId))) return false;
      if (locationIds && !(row.locationId && locationIds.has(row.locationId))) return false;
      if (filters.lentOnly && row.activeLoans.length === 0) return false;
      if (filters.countStatus === "todo" && row.count) return false;
      if (filters.countStatus === "done" && !row.count) return false;
      if (filters.countStatus === "diff" && !(row.count && row.count.newQuantity !== row.quantity)) return false;
      return true;
    });
  }, [rows, filters, categoriesData, locationsData]);

  const countedRows = rows.filter((row) => row.count);
  const diffRows = countedRows.filter((row) => row.count!.newQuantity !== row.quantity);
  const pendingDrafts = Object.keys(drafts).filter((id) => rows.some((row) => row.id === id && !row.count)).length;
  const hasFilters =
    filters.search !== "" ||
    filters.categoryId !== "" ||
    filters.locationId !== "" ||
    filters.countStatus !== "" ||
    filters.lentOnly;

  function handleValidate(event: FormEvent, row: InventoryRow) {
    event.preventDefault();
    const raw = drafts[row.id];
    if (raw === undefined || raw.trim() === "") return;
    const counted = Number(raw);
    if (!Number.isInteger(counted) || counted < 0) {
      notifyError("Indiquez un nombre entier positif ou nul.");
      return;
    }
    saveMutation.mutate({ id: row.id, counted });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Mode inventaire</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 max-w-xl">
            Comptez les pièces présentes en rayon et validez chaque ligne. Rien ne change dans l'inventaire
            principal avant « Tout finir ». Les comptages restent enregistrés : vous pouvez quitter l'onglet et
            revenir plus tard, sur n'importe quel appareil.
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              variant="ghost"
              disabled={countedRows.length === 0 || !isOnline}
              onClick={() => setConfirming("abandon")}
            >
              Tout effacer
            </Button>
            <Button
              disabled={countedRows.length === 0 || !isOnline}
              title={!isOnline ? "Indisponible hors-ligne" : undefined}
              onClick={() => setConfirming("finish")}
            >
              Tout finir
            </Button>
          </div>
        )}
      </div>

      {data && (
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge tone={countedRows.length === rows.length && rows.length > 0 ? "green" : "gray"}>
            {countedRows.length} / {rows.length} compté(s)
          </Badge>
          {diffRows.length > 0 && <Badge tone="amber">{diffRows.length} écart(s)</Badge>}
          {pendingDrafts > 0 && <Badge tone="red">{pendingDrafts} saisie(s) non validée(s)</Badge>}
        </div>
      )}

      {confirming === "finish" && (
        <ConfirmBar
          message={
            <>
              Appliquer les {countedRows.length} comptage(s) à l'inventaire principal ?{" "}
              {diffRows.length > 0
                ? `${diffRows.length} quantité(s) vont changer.`
                : "Aucune quantité ne change."}{" "}
              Les articles non comptés ({rows.length - countedRows.length}) ne seront pas modifiés.
              {pendingDrafts > 0 && (
                <strong className="block mt-1">
                  Attention : {pendingDrafts} saisie(s) non validée(s) seront ignorée(s).
                </strong>
              )}
            </>
          }
          confirmLabel="Appliquer l'inventaire"
          isPending={finishMutation.isPending}
          onConfirm={() => finishMutation.mutate()}
          onCancel={() => setConfirming(null)}
        />
      )}

      {confirming === "abandon" && (
        <ConfirmBar
          message={`Effacer les ${countedRows.length} comptage(s) sans rien appliquer ? L'inventaire principal ne sera pas modifié.`}
          confirmLabel="Tout effacer"
          isPending={abandonMutation.isPending}
          onConfirm={() => abandonMutation.mutate()}
          onCancel={() => setConfirming(null)}
        />
      )}

      <Card className="p-4 flex flex-col gap-3">
        <TextField
          label=""
          placeholder="Rechercher une pièce (nom, référence…)"
          value={filters.search}
          onChange={(e) => setFilter("search", e.target.value)}
        />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <SelectField label="Catégorie" value={filters.categoryId} onChange={(e) => setFilter("categoryId", e.target.value)}>
            <option value="">Toutes</option>
            {categoryOptions.map(({ node, depth }) => (
              <option key={node.id} value={node.id}>
                {"— ".repeat(depth)}
                {node.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Emplacement" value={filters.locationId} onChange={(e) => setFilter("locationId", e.target.value)}>
            <option value="">Tous</option>
            {locationOptions.map(({ node, depth }) => (
              <option key={node.id} value={node.id}>
                {"— ".repeat(depth)}
                {node.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Comptage"
            value={filters.countStatus}
            onChange={(e) => setFilter("countStatus", e.target.value as CountFilter)}
          >
            <option value="">Tous</option>
            <option value="todo">À compter</option>
            <option value="done">Comptés</option>
            <option value="diff">Avec un écart</option>
          </SelectField>
          <SelectField
            label="Prêts"
            value={filters.lentOnly ? "lent" : ""}
            onChange={(e) => setFilter("lentOnly", e.target.value === "lent")}
          >
            <option value="">Tous</option>
            <option value="lent">Avec des pièces prêtées</option>
          </SelectField>
        </div>
        {hasFilters && (
          <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
            <span>
              {visibleRows.length} pièce(s) affichée(s) sur {rows.length}
            </span>
            <Button variant="ghost" className="text-xs px-2 py-1" onClick={() => setFilters(EMPTY_FILTERS)}>
              Réinitialiser les filtres
            </Button>
          </div>
        )}
      </Card>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {isError && !data && <p className="text-red-600">Impossible de charger l'inventaire.</p>}

      {data && visibleRows.length === 0 && (
        <EmptyState
          icon="📋"
          title={rows.length === 0 ? "L'inventaire est vide" : "Aucune pièce trouvée"}
          description={rows.length === 0 ? undefined : "Essayez d'élargir la recherche ou les filtres."}
        />
      )}

      {visibleRows.length > 0 && (
        <Card className="divide-y divide-gray-200 dark:divide-gray-800">
          {visibleRows.map((row) => (
            <InventoryLine
              key={row.id}
              row={row}
              draft={drafts[row.id] ?? ""}
              canEdit={canEdit && isOnline}
              isSaving={saveMutation.isPending && saveMutation.variables?.id === row.id}
              isCancelling={cancelMutation.isPending && cancelMutation.variables === row.id}
              onDraftChange={(value) => setDraft(row.id, value)}
              onValidate={(event) => handleValidate(event, row)}
              onCancelCount={() => cancelMutation.mutate(row.id)}
              onEditCount={() => setDraft(row.id, String(row.count!.countedQuantity))}
            />
          ))}
        </Card>
      )}
    </div>
  );
}

function InventoryLine({
  row,
  draft,
  canEdit,
  isSaving,
  isCancelling,
  onDraftChange,
  onValidate,
  onCancelCount,
  onEditCount,
}: {
  row: InventoryRow;
  draft: string;
  canEdit: boolean;
  isSaving: boolean;
  isCancelling: boolean;
  onDraftChange: (value: string) => void;
  onValidate: (event: FormEvent) => void;
  onCancelCount: () => void;
  onEditCount: () => void;
}) {
  const lent = row.activeLoans.length;
  const count = row.count;
  // Une fois validée, la ligne affiche le résultat ; « Modifier » rouvre la saisie.
  const editing = !count || draft !== "";
  const loansChanged = count && count.activeLoansAtCount !== lent;
  const previewTotal = draft.trim() !== "" && Number.isInteger(Number(draft)) ? Number(draft) + lent : null;

  return (
    <div className="p-3 sm:p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">{row.name}</div>
        <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
          {row.reference}
          {row.category && ` · ${row.category.name}`}
          {row.location && ` · ${row.location.name}`}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
          <span>
            Actuel : <strong>{row.quantity}</strong>
          </span>
          {lent > 0 && (
            <span title={borrowersLabel(row)}>
              <Badge tone="amber">
                🔁 {lent} prêtée(s) : {borrowersLabel(row)}
              </Badge>
            </span>
          )}
        </div>
      </div>

      {editing ? (
        <form onSubmit={onValidate} className="flex items-end gap-2 shrink-0">
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`count-${row.id}`} className="text-xs text-gray-500 dark:text-gray-400">
              {lent > 0 ? "Compté en rayon" : "Compté"}
            </label>
            <input
              id={`count-${row.id}`}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={draft}
              disabled={!canEdit}
              onChange={(e) => onDraftChange(e.target.value)}
              className="w-24 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <Button type="submit" disabled={!canEdit || draft.trim() === "" || isSaving}>
            {isSaving ? "…" : "Valider"}
          </Button>
          {count && (
            <Button type="button" variant="ghost" className="px-2" onClick={() => onDraftChange("")}>
              ✕
            </Button>
          )}
          {previewTotal !== null && lent > 0 && (
            <span className="text-xs text-gray-500 dark:text-gray-400 self-center hidden sm:inline">
              = {previewTotal} au total
            </span>
          )}
        </form>
      ) : (
        <div className="flex flex-col gap-1 sm:items-end shrink-0 text-sm">
          <div className="flex items-center gap-2">
            <Badge tone={count.newQuantity === row.quantity ? "green" : "amber"}>
              ✓ Compté : {count.countedQuantity}
              {count.activeLoansAtCount > 0 && ` + ${count.activeLoansAtCount} prêtée(s)`} → {count.newQuantity}
              {count.newQuantity !== row.quantity &&
                ` (${count.newQuantity > row.quantity ? "+" : ""}${count.newQuantity - row.quantity})`}
            </Badge>
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-400">
            {count.countedBy ? `${count.countedBy}, ` : ""}
            {formatDateTime(count.countedAt)}
          </div>
          {loansChanged && (
            <div className="text-xs text-amber-700 dark:text-amber-400">
              Les prêts ont changé depuis ce comptage ({count.activeLoansAtCount} → {lent}) : recomptez si besoin.
            </div>
          )}
          {canEdit && (
            <div className="flex gap-1">
              <Button variant="ghost" className="text-xs px-2 py-1" onClick={onEditCount}>
                Modifier
              </Button>
              <Button variant="ghost" className="text-xs px-2 py-1" disabled={isCancelling} onClick={onCancelCount}>
                Annuler le comptage
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
