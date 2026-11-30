import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  adjustQuantity,
  createLoan,
  deleteClothingItem,
  getClothingItem,
  getClothingMovements,
} from "../api/clothes";
import { listPeople } from "../api/people";
import { canWriteInventory, type ClothingItem } from "../api/types";
import { PersonPicker } from "../components/PersonPicker";
import { Badge, Button, Card, ConfirmBar, SelectField, Spinner } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useOffline } from "../context/OfflineContext";
import { useToast } from "../context/ToastContext";
import { readBackOrigin } from "../lib/backOrigin";
import { toUserMessage } from "../lib/errorMessage";
import { forgetRecentItem, recordRecentItem } from "../lib/recentItems";
import { useReturnLoan } from "../hooks/useReturnLoan";
import { formatDateTime, formatEuros } from "../lib/format";


function BackLink() {
  const location = useLocation();
  const navigate = useNavigate();
  const origin = readBackOrigin(location.state);
  const classes = "self-start text-sm text-gray-600 hover:text-brand-600 dark:text-gray-400";

  if (origin) {
    return (
      <Link to={origin.backTo} className={classes}>
        ← Retour à « {origin.backLabel} »
      </Link>
    );
  }

  // `key === "default"` = première page de la session : il n'y a pas d'historique interne
  // où revenir (accès direct, favori, rechargement), on renvoie donc vers la liste complète.
  if (location.key === "default") {
    return (
      <Link to="/clothes" className={classes}>
        ← Retour aux costumes
      </Link>
    );
  }

  return (
    <button type="button" onClick={() => navigate(-1)} className={classes}>
      ← Retour
    </button>
  );
}

const REMOVE_REASONS = ["Perdue", "Abîmée ou jetée", "Donnée ou vendue", "Erreur de comptage", "Autre"];

export default function ClothingDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();
  const { user } = useAuth();
  const canEdit = canWriteInventory(user?.role);
  const { isOnline, queueAdjustQuantity, queueLend } = useOffline();
  const { giveBack, isPending: isReturning } = useReturnLoan();
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [showLendForm, setShowLendForm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // −1 retire définitivement une pièce du stock : on demande pourquoi avant de le faire.
  const [removing, setRemoving] = useState(false);
  const [removeReason, setRemoveReason] = useState(REMOVE_REASONS[0]);

  const { data: peopleData } = useQuery({ queryKey: ["people"], queryFn: listPeople });
  const people = peopleData?.people ?? [];

  const { data, isLoading, isError } = useQuery({
    queryKey: ["clothes", id],
    queryFn: () => getClothingItem(id!),
  });

  const { data: movementsData } = useQuery({
    queryKey: ["clothes", id, "movements"],
    queryFn: () => getClothingMovements(id!),
  });

  // Alimente les raccourcis « Reprendre où vous en étiez » du tableau de bord.
  const loadedItem = data?.item;
  useEffect(() => {
    if (loadedItem) {
      recordRecentItem({ id: loadedItem.id, name: loadedItem.name, reference: loadedItem.reference });
    }
  }, [loadedItem]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["clothes"] });
    // Les prêts apparaissent aussi dans Prêts et Personnes.
    queryClient.invalidateQueries({ queryKey: ["loans"] });
    queryClient.invalidateQueries({ queryKey: ["people"] });
  };

  const adjustMutation = useMutation({
    mutationFn: ({ delta, reason }: { delta: number; reason?: string }) => adjustQuantity(id!, delta, reason),
    onSuccess: () => {
      invalidate();
      setRemoving(false);
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'ajuster le stock.")),
  });

  const lendMutation = useMutation({
    mutationFn: () => createLoan(id!, selectedPersonId),
    onSuccess: () => {
      invalidate();
      setShowLendForm(false);
      setSelectedPersonId("");
      notifySuccess(`Pièce prêtée à ${people.find((p) => p.id === selectedPersonId)?.name ?? "la personne choisie"}.`);
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de prêter cette pièce.")),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteClothingItem(id!),
    onSuccess: () => {
      invalidate();
      forgetRecentItem(id!);
      notifySuccess("Costume supprimé.");
      navigate("/clothes");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de supprimer ce costume.")),
  });

  function handleAdjust(delta: number, item: ClothingItem, reason?: string) {
    if (!isOnline) {
      queueAdjustQuantity(item, delta);
      setRemoving(false);
      notifySuccess("Hors-ligne : ajustement enregistré, sera synchronisé au retour du réseau.");
      return;
    }
    adjustMutation.mutate({ delta, reason });
  }

  function handleLend(item: ClothingItem) {
    if (!isOnline) {
      const person = people.find((p) => p.id === selectedPersonId);
      if (!person) return;
      queueLend(item, person.id, person.name);
      setShowLendForm(false);
      setSelectedPersonId("");
      notifySuccess("Hors-ligne : prêt enregistré, sera synchronisé au retour du réseau.");
      return;
    }
    lendMutation.mutate();
  }

  function handleReturn(item: ClothingItem, loanId: string, borrowerName: string) {
    giveBack([{ itemId: item.id, itemName: item.name, loanId, borrowerName }]);
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (isError || !data) {
    return <p className="text-red-600">Impossible de charger ce costume.</p>;
  }

  const item = data.item;

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-4">
      <BackLink />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{item.name}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{item.reference}</p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Link to={isOnline ? `/clothes/${item.id}/edit` : "#"} aria-disabled={!isOnline}>
              <Button variant="secondary" disabled={!isOnline} title={!isOnline ? "Indisponible hors-ligne" : undefined}>
                Modifier
              </Button>
            </Link>
            <Button
              variant="danger"
              disabled={!isOnline}
              title={!isOnline ? "Indisponible hors-ligne" : undefined}
              onClick={() => setConfirmDelete(true)}
            >
              Supprimer
            </Button>
          </div>
        )}
      </div>

      {confirmDelete && (
        <ConfirmBar
          message={<>Supprimer définitivement « {item.name} » et son historique de prêts et de mouvements ?</>}
          onConfirm={() => deleteMutation.mutate()}
          onCancel={() => setConfirmDelete(false)}
          isPending={deleteMutation.isPending}
        />
      )}

      <Card className="p-4 md:p-6 grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
        <div>
          <div className="text-gray-500 dark:text-gray-400">Catégorie</div>
          <div className="font-medium">{item.category?.name ?? "—"}</div>
        </div>
        <div>
          <div className="text-gray-500 dark:text-gray-400">État</div>
          <div className="font-medium">{item.condition?.name ?? "—"}</div>
        </div>
        <div>
          <div className="text-gray-500 dark:text-gray-400">Emplacement</div>
          <div className="font-medium">{item.location?.name ?? "—"}</div>
        </div>
        {item.estimatedValue && (
          <>
            <div>
              <div className="text-gray-500 dark:text-gray-400">Valeur estimée (par pièce)</div>
              <div className="font-medium">{formatEuros(Number(item.estimatedValue))}</div>
            </div>
            <div>
              <div className="text-gray-500 dark:text-gray-400">Valeur totale ({item.quantity} pièce{item.quantity > 1 ? "s" : ""})</div>
              <div className="font-medium">{formatEuros(Number(item.estimatedValue) * item.quantity)}</div>
            </div>
          </>
        )}
        {item.description && (
          <div className="col-span-2 md:col-span-3">
            <div className="text-gray-500 dark:text-gray-400">Description</div>
            <div className="font-medium whitespace-pre-wrap">{item.description}</div>
          </div>
        )}
      </Card>

      {/* Une seule carte : combien on en possède (corrigeable par −1 / +1), combien sont là. */}
      <Card className="p-4 md:p-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Stock et disponibilité</h2>
          <div className="flex items-center gap-3">
            {canEdit && (
              <Button
                variant="secondary"
                aria-label="Retirer une pièce du stock"
                onClick={() => setRemoving(true)}
                disabled={item.availableQuantity <= 0 || adjustMutation.isPending}
              >
                −1
              </Button>
            )}
            <span className="text-center">
              <span className="text-xl font-semibold">{item.quantity}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                pièce{item.quantity > 1 ? "s" : ""} au total
              </span>
            </span>
            {canEdit && (
              <Button
                variant="secondary"
                aria-label="Ajouter une pièce au stock"
                onClick={() => handleAdjust(1, item)}
                disabled={adjustMutation.isPending}
              >
                +1
              </Button>
            )}
          </div>
        </div>
        {removing && (
          <div className="flex flex-col gap-2 rounded-lg border border-red-300 dark:border-red-800 p-3 sm:flex-row sm:items-end">
            <SelectField
              label="Retirer une pièce du stock : pourquoi ?"
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              className="flex-1"
            >
              {REMOVE_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {reason}
                </option>
              ))}
            </SelectField>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setRemoving(false)}>
                Annuler
              </Button>
              <Button
                variant="danger"
                disabled={adjustMutation.isPending}
                onClick={() => handleAdjust(-1, item, `Retrait : ${removeReason.toLocaleLowerCase("fr")}`)}
              >
                Retirer 1 pièce
              </Button>
            </div>
          </div>
        )}

        <p className="font-medium text-gray-900 dark:text-gray-100">
          {item.availableQuantity} / {item.quantity} disponible{item.quantity > 1 ? "s" : ""}
          {item.activeLoans.length > 0 &&
            ` · ${item.activeLoans.length} prêtée${item.activeLoans.length > 1 ? "s" : ""}`}
        </p>

        {item.activeLoans.length > 0 && (
          <ul className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
            {item.activeLoans.map((loan) => {
              const pendingSync = loan.id.startsWith("offline-");
              return (
                <li key={loan.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <Badge tone="amber">{loan.borrowerName}</Badge>
                    <span className="ml-2 text-gray-500 dark:text-gray-400">
                      {pendingSync ? "en attente de synchronisation" : `depuis le ${formatDateTime(loan.lentAt)}`}
                    </span>
                  </div>
                  {canEdit && (
                    <Button
                      variant="secondary"
                      disabled={pendingSync || isReturning}
                      title={pendingSync ? "Ce prêt sera synchronisé avant de pouvoir être rendu." : undefined}
                      onClick={() => handleReturn(item, loan.id, loan.borrowerName)}
                    >
                      Rendre
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {canEdit && item.availableQuantity <= 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {item.quantity === 0
              ? "Aucune pièce en stock : ajoutez-en avec +1 pour pouvoir la prêter."
              : "Toutes les pièces sont prêtées : enregistrez un retour pour pouvoir la prêter à nouveau."}
          </p>
        )}

        {canEdit &&
          item.availableQuantity > 0 &&
          (showLendForm ? (
            <div className="flex flex-col gap-2">
              {people.length === 0 ? (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Aucune personne enregistrée.{" "}
                  <Link to="/personnes" className="text-brand-600 hover:underline">
                    Ajoutez-en une d'abord
                  </Link>{" "}
                  : on ne prête qu'à une personne enregistrée, pour éviter les doublons.
                </p>
              ) : (
                <>
                  <PersonPicker people={people} selectedPersonId={selectedPersonId} onSelect={setSelectedPersonId} />
                  <Button
                    className="self-start"
                    onClick={() => handleLend(item)}
                    disabled={!selectedPersonId || lendMutation.isPending}
                  >
                    Confirmer
                  </Button>
                </>
              )}
              <Button variant="secondary" className="self-start" onClick={() => setShowLendForm(false)}>
                Annuler
              </Button>
            </div>
          ) : (
            <Button variant="secondary" className="self-start" onClick={() => setShowLendForm(true)}>
              Prêter une pièce
            </Button>
          ))}
      </Card>

      <Card className="p-4 md:p-6">
        <h2 className="font-semibold mb-3">Historique des mouvements</h2>
        {!movementsData || movementsData.movements.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">Aucun mouvement enregistré.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
            {movementsData.movements.map((m) => (
              <li key={m.id} className="py-2 flex items-center justify-between text-sm">
                <span>{m.reason ?? "Mouvement de stock"}</span>
                <span className="flex items-center gap-3">
                  <span className={m.delta > 0 ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-red-600 dark:text-red-400 font-medium"}>
                    {m.delta > 0 ? `+${m.delta}` : m.delta}
                  </span>
                  <span className="text-gray-400">{formatDateTime(m.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
