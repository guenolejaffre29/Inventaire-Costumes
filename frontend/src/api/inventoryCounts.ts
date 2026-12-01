import { apiFetch } from "./client";
import type { ActiveLoan } from "./types";

export interface InventoryCount {
  /** Pièces vues en rayon. */
  countedQuantity: number;
  /** Prêts en cours au moment du comptage (les pièces prêtées ne peuvent pas être vues). */
  activeLoansAtCount: number;
  /** Total qui sera appliqué par « Tout finir » : compté + prêts figés au comptage. */
  newQuantity: number;
  countedAt: string;
  countedBy: string | null;
}

export interface InventoryRow {
  id: string;
  reference: string;
  name: string;
  /** Nombre actuel de l'inventaire principal, en direct. */
  quantity: number;
  categoryId: string | null;
  locationId: string | null;
  conditionId: string | null;
  category: { id: string; name: string } | null;
  location: { id: string; name: string } | null;
  condition: { id: string; name: string } | null;
  activeLoans: ActiveLoan[];
  count: InventoryCount | null;
}

export function listInventoryRows() {
  return apiFetch<{ items: InventoryRow[] }>("/inventory-counts");
}

export function saveInventoryCount(clothingItemId: string, countedQuantity: number) {
  return apiFetch<{ count: InventoryCount }>(`/inventory-counts/${clothingItemId}`, {
    method: "PUT",
    body: { countedQuantity },
  });
}

export function deleteInventoryCount(clothingItemId: string) {
  return apiFetch<void>(`/inventory-counts/${clothingItemId}`, { method: "DELETE" });
}

export function abandonInventory() {
  return apiFetch<void>("/inventory-counts", { method: "DELETE" });
}

export function finishInventory() {
  return apiFetch<{ applied: number; changed: number }>("/inventory-counts/finish", { method: "POST" });
}
