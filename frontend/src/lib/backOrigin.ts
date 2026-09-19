/** Origine transmise dans l'état de navigation quand on ouvre une fiche depuis une liste.
 * Elle permet à la fiche d'offrir un retour nommé vers cette liste précise (ex. la catégorie
 * consultée), au lieu d'un simple retour arrière anonyme. */
export interface BackOrigin {
  backTo: string;
  backLabel: string;
}

export function readBackOrigin(state: unknown): BackOrigin | null {
  if (!state || typeof state !== "object") return null;
  const { backTo, backLabel } = state as Partial<BackOrigin>;
  return typeof backTo === "string" && typeof backLabel === "string" ? { backTo, backLabel } : null;
}
