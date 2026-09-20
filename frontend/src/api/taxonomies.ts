import { apiFetch } from "./client";
import type { Category, Condition, Location } from "./types";

function createTaxonomyApi<T, TListKey extends string>(resourcePath: string, listKey: TListKey) {
  return {
    list: () => apiFetch<Record<TListKey, T[]>>(`/${resourcePath}`),
    create: (input: { name: string; parentId?: string | null }) =>
      apiFetch<{ [key: string]: T }>(`/${resourcePath}`, { method: "POST", body: input }),
    update: (id: string, input: { name?: string; parentId?: string | null }) =>
      apiFetch<{ [key: string]: T }>(`/${resourcePath}/${id}`, { method: "PATCH", body: input }),
    remove: (id: string) => apiFetch<void>(`/${resourcePath}/${id}`, { method: "DELETE" }),
    reorder: (orderedIds: string[]) =>
      apiFetch<{ ok: true }>(`/${resourcePath}/reorder`, { method: "POST", body: { orderedIds } }),
    listKey,
  };
}

export const categoriesApi = createTaxonomyApi<Category, "categories">("categories", "categories");
export const locationsApi = createTaxonomyApi<Location, "locations">("locations", "locations");
export const conditionsApi = createTaxonomyApi<Condition, "conditions">("conditions", "conditions");

export interface CategoryValueEntry {
  categoryId: string;
  directValue: number;
  directItemCount: number;
  directQuantity: number;
  directUnpricedCount: number;
  totalValue: number;
  totalItemCount: number;
  totalQuantity: number;
  totalUnpricedCount: number;
}

export interface CategoryValuesResponse {
  values: CategoryValueEntry[];
  uncategorized: { value: number; itemCount: number; quantity: number; unpricedCount: number };
  grandTotal: number;
}

/** Valeur estimée de l'inventaire agrégée par catégorie (voir onglet « Valeur »). */
export function fetchCategoryValues() {
  return apiFetch<CategoryValuesResponse>("/categories/values");
}
