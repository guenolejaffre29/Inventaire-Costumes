const EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Montant à la française : « 9 929,35 € » plutôt que « 9929.35 € ». */
export function formatEuros(value: number): string {
  return EUROS.format(value);
}
