import { apiFetch } from "./client";
import type { ClothingItem } from "./types";

export interface ClothesFilters {
  search?: string;
  categoryId?: string;
  locationId?: string;
  conditionId?: string;
  status?: "available" | "lent";
  lowStock?: boolean;
  sortBy?: "name" | "createdAt" | "quantity" | "estimatedValue";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function listClothes(filters: ClothesFilters) {
  return apiFetch<{ items: ClothingItem[]; total: number; page: number; pageSize: number }>("/clothes", {
    query: filters as Record<string, string | number | boolean | undefined>,
  });
}

export function getClothingItem(id: string) {
  return apiFetch<{ item: ClothingItem }>(`/clothes/${id}`);
}

export interface ClothingInput {
  name: string;
  /** Facultative : laissée vide, une référence est générée automatiquement à partir du nom. */
  reference?: string;
  categoryId?: string | null;
  conditionId?: string | null;
  locationId?: string | null;
  quantity: number;
  estimatedValue?: number | null;
  description?: string | null;
}

export function createClothingItem(input: ClothingInput) {
  return apiFetch<{ item: ClothingItem }>("/clothes", { method: "POST", body: input });
}

export function updateClothingItem(id: string, input: Partial<ClothingInput>) {
  return apiFetch<{ item: ClothingItem }>(`/clothes/${id}`, { method: "PATCH", body: input });
}

export function deleteClothingItem(id: string) {
  return apiFetch<void>(`/clothes/${id}`, { method: "DELETE" });
}

export function adjustQuantity(id: string, delta: number, reason?: string) {
  return apiFetch<{ item: ClothingItem }>(`/clothes/${id}/adjust-quantity`, {
    method: "POST",
    body: { delta, reason },
  });
}

export function createLoan(id: string, personId: string) {
  return apiFetch<{ item: ClothingItem }>(`/clothes/${id}/loans`, { method: "POST", body: { personId } });
}

export function returnLoan(id: string, loanId: string) {
  return apiFetch<{ item: ClothingItem }>(`/clothes/${id}/loans/${loanId}/return`, { method: "POST" });
}

/** Annule un retour enregistré par erreur (bouton « Annuler » du message de confirmation). */
export function undoReturnLoan(id: string, loanId: string) {
  return apiFetch<{ item: ClothingItem }>(`/clothes/${id}/loans/${loanId}/undo-return`, { method: "POST" });
}

export function getClothingMovements(id: string) {
  return apiFetch<{ movements: { id: string; delta: number; reason: string | null; createdAt: string }[] }>(
    `/clothes/${id}/movements`,
  );
}

export interface ImportSummary {
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

export function importClothesCsv(csv: string) {
  return apiFetch<ImportSummary>("/clothes/import", { method: "POST", body: { csv } });
}
