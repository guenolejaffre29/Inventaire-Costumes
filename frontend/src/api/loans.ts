import { apiFetch } from "./client";
import type { Loan } from "./types";

/** Soit une recherche textuelle, soit une personne précise (exacte, pour les liens internes). */
export function listLoans(target: { search?: string; personId?: string }, page = 1) {
  return apiFetch<{ loans: Loan[]; total: number; page: number; pageSize: number }>("/loans", {
    query: { ...target, page },
  });
}

export function searchBorrowers(search: string) {
  return apiFetch<{ borrowers: string[] }>("/loans/borrowers", { query: { search } });
}

export interface CurrentBorrower {
  id: string;
  name: string;
  itemCount: number;
  since: string;
}

export function listCurrentBorrowers() {
  return apiFetch<{ borrowers: CurrentBorrower[] }>("/loans/current-borrowers");
}

/** Tous les prêts en cours (onglet « Prêts »), filtrables par personne, costume ou référence. */
export function listActiveLoans(search: string) {
  return apiFetch<{ loans: Loan[] }>("/loans/active", { query: { search: search || undefined } });
}
