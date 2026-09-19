/** Fiches costume récemment ouvertes, pour les raccourcis du tableau de bord.
 * Stocké dans le navigateur : c'est un confort de navigation propre à l'appareil,
 * pas une donnée métier — rien n'est envoyé au serveur. */

export interface RecentItem {
  id: string;
  name: string;
  reference: string;
  viewedAt: string;
}

const STORAGE_KEY = "recent-items-v1";
const MAX_ITEMS = 6;

export function getRecentItems(): RecentItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RecentItem[]) : [];
  } catch {
    return [];
  }
}

export function recordRecentItem(item: { id: string; name: string; reference: string }): void {
  const entry: RecentItem = { id: item.id, name: item.name, reference: item.reference, viewedAt: new Date().toISOString() };
  const next = [entry, ...getRecentItems().filter((i) => i.id !== item.id)].slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Stockage indisponible (navigation privée, quota) : on abandonne sans bruit.
  }
}

/** Retire une fiche supprimée pour ne pas proposer un raccourci vers une page inexistante. */
export function forgetRecentItem(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(getRecentItems().filter((i) => i.id !== id)));
  } catch {
    // idem
  }
}
