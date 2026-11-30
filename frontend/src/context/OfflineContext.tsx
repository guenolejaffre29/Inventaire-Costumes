import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import * as clothesApi from "../api/clothes";
import { ApiError } from "../api/client";
import type { ClothingItem } from "../api/types";
import {
  enqueue,
  getQueue,
  removeFromQueue,
  type OfflineAction,
} from "../lib/offlineQueue";
import { useToast } from "./ToastContext";

interface OfflineContextValue {
  isOnline: boolean;
  queue: OfflineAction[];
  queueAdjustQuantity: (item: ClothingItem, delta: number) => void;
  queueLend: (item: ClothingItem, personId: string, borrowerName: string) => void;
  queueReturn: (item: Pick<ClothingItem, "id" | "name">, loanId: string, borrowerName: string) => void;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

/** Applique le même effet qu'aurait la vraie mutation, dans le cache local, sur toutes les
 * variantes de requêtes concernées (fiche détail + toutes les pages de liste en cache). */
function applyOptimisticUpdate(
  queryClient: ReturnType<typeof useQueryClient>,
  itemId: string,
  updater: (item: ClothingItem) => ClothingItem,
) {
  queryClient.setQueriesData<{ item: ClothingItem }>({ queryKey: ["clothes", itemId] }, (old) =>
    old ? { ...old, item: updater(old.item) } : old,
  );
  queryClient.setQueriesData<{ items: ClothingItem[]; total: number; page: number; pageSize: number }>(
    { queryKey: ["clothes"] },
    (old) => (old && "items" in old ? { ...old, items: old.items.map((i) => (i.id === itemId ? updater(i) : i)) } : old),
  );
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { notifySuccess, notifyError } = useToast();
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [queue, setQueue] = useState<OfflineAction[]>(() => getQueue());
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const sync = useCallback(async () => {
    if (isSyncing) return;
    const pending = getQueue();
    if (pending.length === 0) return;

    setIsSyncing(true);
    let succeeded = 0;
    let failed = 0;

    let rejectedSession = false;

    for (const action of pending) {
      try {
        if (action.type === "adjust-quantity") {
          await clothesApi.adjustQuantity(action.itemId, action.delta, "Ajustement hors-ligne synchronisé");
        } else if (action.type === "lend") {
          await clothesApi.createLoan(action.itemId, action.personId);
        } else if (action.type === "return") {
          await clothesApi.returnLoan(action.itemId, action.loanId);
        }
        removeFromQueue(action.id);
        succeeded += 1;
      } catch (err) {
        // Session refusée : le compte a été supprimé, désactivé ou déconnecté pendant la coupure.
        // Réessayer ne servira à rien, et ces actions ne doivent pas être appliquées : on vide
        // la file plutôt que de laisser l'erreur se répéter à chaque reconnexion.
        if (err instanceof ApiError && err.status === 401) {
          rejectedSession = true;
          break;
        }
        // L'article a peut-être été supprimé, ou une autre erreur serveur : on laisse l'action
        // dans la file (visible par l'utilisateur) plutôt que de perdre l'information silencieusement.
        failed += 1;
      }
    }

    if (rejectedSession) {
      const abandoned = getQueue();
      for (const action of abandoned) removeFromQueue(action.id);
      setQueue([]);
      setIsSyncing(false);
      notifyError(
        `Votre compte n'a plus accès à l'inventaire. ${abandoned.length} action(s) faite(s) hors ligne n'ont pas été enregistrées.`,
      );
      return;
    }

    setQueue(getQueue());
    queryClient.invalidateQueries({ queryKey: ["clothes"] });
    // Les prêts apparaissent aussi dans Prêts, Emprunts et Personnes.
    queryClient.invalidateQueries({ queryKey: ["loans"] });
    queryClient.invalidateQueries({ queryKey: ["people"] });
    setIsSyncing(false);

    if (succeeded > 0) {
      notifySuccess(`${succeeded} action(s) hors-ligne synchronisée(s).`);
    }
    if (failed > 0) {
      notifyError(`${failed} action(s) hors-ligne n'ont pas pu être synchronisées (article modifié/supprimé ?).`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSyncing, queryClient, notifySuccess, notifyError]);

  useEffect(() => {
    if (isOnline) {
      void sync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  function queueAdjustQuantity(item: ClothingItem, delta: number) {
    enqueue({ type: "adjust-quantity", itemId: item.id, itemName: item.name, delta });
    setQueue(getQueue());
    applyOptimisticUpdate(queryClient, item.id, (i) => ({ ...i, quantity: Math.max(0, i.quantity + delta) }));
  }

  function queueLend(item: ClothingItem, personId: string, borrowerName: string) {
    enqueue({ type: "lend", itemId: item.id, itemName: item.name, personId, borrowerName });
    setQueue(getQueue());
    applyOptimisticUpdate(queryClient, item.id, (i) => ({
      ...i,
      availableQuantity: i.availableQuantity - 1,
      activeLoans: [
        ...i.activeLoans,
        { id: `offline-${crypto.randomUUID()}`, personId, borrowerName, lentAt: new Date().toISOString() },
      ],
    }));
  }

  function queueReturn(item: Pick<ClothingItem, "id" | "name">, loanId: string, borrowerName: string) {
    enqueue({ type: "return", itemId: item.id, itemName: item.name, loanId, borrowerName });
    setQueue(getQueue());
    applyOptimisticUpdate(queryClient, item.id, (i) => ({
      ...i,
      availableQuantity: i.availableQuantity + 1,
      activeLoans: i.activeLoans.filter((l) => l.id !== loanId),
    }));
  }

  return (
    <OfflineContext.Provider value={{ isOnline, queue, queueAdjustQuantity, queueLend, queueReturn }}>
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error("useOffline doit être utilisé dans un OfflineProvider.");
  return ctx;
}
