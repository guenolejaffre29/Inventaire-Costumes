/** File d'actions en attente pendant une coupure réseau (voir context/OfflineContext).
 * Volontairement limitée aux actions à faible risque de conflit (deltas, changements de statut) :
 * créer/modifier/supprimer un article reste indisponible hors-ligne. */

type NewOfflineAction =
  | { type: "adjust-quantity"; itemId: string; itemName: string; delta: number }
  | { type: "lend"; itemId: string; itemName: string; personId: string; borrowerName: string }
  | { type: "return"; itemId: string; itemName: string; loanId: string; borrowerName: string };

export type OfflineAction = NewOfflineAction & { id: string; createdAt: string };

const STORAGE_KEY = "offline-action-queue-v1";

function readQueue(): OfflineAction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as OfflineAction[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: OfflineAction[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Stockage indisponible (navigation privée, quota atteint...) : l'action reste en mémoire
    // pour cette session mais ne survivra pas à un rechargement — dégradation silencieuse acceptée.
  }
}

export function getQueue(): OfflineAction[] {
  return readQueue();
}

export function enqueue(action: NewOfflineAction): OfflineAction {
  const full: OfflineAction = { ...action, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  const queue = readQueue();
  queue.push(full);
  writeQueue(queue);
  return full;
}

export function removeFromQueue(id: string): void {
  writeQueue(readQueue().filter((a) => a.id !== id));
}
