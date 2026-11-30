const EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Montant à la française : « 9 929,35 € » plutôt que « 9929.35 € ». */
export function formatEuros(value: number): string {
  return EUROS.format(value);
}

const DATE_TIME = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const DATE_ONLY = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

/** La seule écriture des dates de l'application : « 30 nov. 2026, 13:45 ». */
export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso));
}

/** Même écriture sans l'heure, quand elle n'a pas de sens : « 30 nov. 2026 ». */
export function formatDay(iso: string): string {
  return DATE_ONLY.format(new Date(iso));
}
