import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  adjustQuantity,
  createLoan,
  deleteClothingItem,
  getClothingItem,
  getClothingMovements,
  returnLoan,
} from "../api/clothes";
import { listPeople } from "../api/people";
import { canWriteInventory, type ClothingItem } from "../api/types";
import { PersonPicker } from "../components/PersonPicker";
import { Badge, Button, Card, Spinner } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useOffline } from "../context/OfflineContext";
import { useToast } from "../context/ToastContext";
import { readBackOrigin } from "../lib/backOrigin";
import { toUserMessage } from "../lib/errorMessage";
import { forgetRecentItem, recordRecentItem } from "../lib/recentItems";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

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

export default function ClothingDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();
  const { user } = useAuth();
  const canEdit = canWriteInventory(user?.role);
  const { isOnline, queueAdjustQuantity, queueLend, queueReturn } = useOffline();
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [showLendForm, setShowLendForm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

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
  };

  const adjustMutation = useMutation({
    mutationFn: (delta: number) => adjustQuantity(id!, delta),
    onSuccess: invalidate,
    onError: (err) => notifyError(toUserMessage(err, "Impossible d'ajuster le stock.")),
  });

  const lendMutation = useMutation({
    mutationFn: () => createLoan(id!, selectedPersonId),
    onSuccess: () => {
      invalidate();
      setShowLendForm(false);
      setSelectedPersonId("");
      notifySuccess("Pièce marquée comme empruntée.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de prêter cette pièce.")),
  });

  const returnMutation = useMutation({
    mutationFn: (loanId: string) => returnLoan(id!, loanId),
    onSuccess: () => {
      invalidate();
      notifySuccess("Pièce marquée comme rendue.");
    },
    onError: (err) => notifyError(toUserMessage(err, "Impossible de marquer cette pièce comme rendue.")),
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

  function handleAdjust(delta: number, item: ClothingItem) {
    if (!isOnline) {
      queueAdjustQuantity(item, delta);
      notifySuccess("Hors-ligne : ajustement enregistré, sera synchronisé au retour du réseau.");
      return;
    }
    adjustMutation.mutate(delta);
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
    if (!isOnline) {
      queueReturn(item, loanId, borrowerName);
      notifySuccess("Hors-ligne : retour enregistré, sera synchronisé au retour du réseau.");
      return;
    }
    returnMutation.mutate(loanId);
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
        <Card className="p-4 border-red-300 dark:border-red-800 flex items-center justify-between gap-3">
          <p className="text-sm">Confirmer la suppression définitive de « {item.name} » ?</p>
          <div className="flex gap-2 shrink-0">
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Annuler
            </Button>
            <Button variant="danger" onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending}>
              Confirmer
            </Button>
          </div>
        </Card>
      )}

      <Card className="p-4 md:p-6 grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
        <div>
          <div className="text-gray-500 dark:text-gray-400">Catégorie</div>
          <div className="font-medium">{item.category?.name ?? "—"}</div>
        </div>
        <div>
          <div className="text-gray-500 dark:text-gray-400">Taille</div>
          <div className="font-medium">{item.size ?? "—"}</div>
        </div>
        <div>
          <div className="text-gray-500 dark:text-gray-400">Couleur</div>
          <div className="font-medium">{item.color ?? "—"}</div>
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
              <div className="font-medium">{Number(item.estimatedValue).toFixed(2)} €</div>
            </div>
            <div>
              <div className="text-gray-500 dark:text-gray-400">Valeur totale ({item.quantity} pièce{item.quantity > 1 ? "s" : ""})</div>
              <div className="font-medium">{(Number(item.estimatedValue) * item.quantity).toFixed(2)} €</div>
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

      <Card className="p-4 md:p-6 flex flex-col gap-3">
        <h2 className="font-semibold">Stock</h2>
        <div className="flex items-center gap-3">
          {canEdit && (
            <Button
              variant="secondary"
              onClick={() => handleAdjust(-1, item)}
              disabled={item.availableQuantity <= 0 || adjustMutation.isPending}
            >
              −1
            </Button>
          )}
          <span className="text-xl font-semibold w-10 text-center">{item.quantity}</span>
          {canEdit && (
            <Button variant="secondary" onClick={() => handleAdjust(1, item)} disabled={adjustMutation.isPending}>
              +1
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-4 md:p-6 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Disponibilité</h2>
          <span
            className={`font-medium ${item.availableQuantity <= 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}
          >
            {item.availableQuantity} / {item.quantity} disponible{item.quantity > 1 ? "s" : ""}
          </span>
        </div>

        {item.activeLoans.length > 0 && (
          <ul className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
            {item.activeLoans.map((loan) => {
              const pendingSync = loan.id.startsWith("offline-");
              return (
                <li key={loan.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <Badge tone="amber">{loan.borrowerName}</Badge>
                    <span className="ml-2 text-gray-500 dark:text-gray-400">
                      {pendingSync ? "en attente de synchronisation" : `depuis le ${formatDate(loan.lentAt)}`}
                    </span>
                  </div>
                  {canEdit && (
                    <Button
                      variant="secondary"
                      disabled={pendingSync || returnMutation.isPending}
                      title={pendingSync ? "Cet emprunt sera synchronisé avant de pouvoir être rendu." : undefined}
                      onClick={() => handleReturn(item, loan.id, loan.borrowerName)}
                    >
                      Marquer comme rendu
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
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
                  : les prêts se font depuis cette liste pour éviter les doublons.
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
                  <span className="text-gray-400">{formatDate(m.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
