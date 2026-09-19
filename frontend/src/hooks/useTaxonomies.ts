import { useQuery } from "@tanstack/react-query";
import { categoriesApi, conditionsApi, locationsApi } from "../api/taxonomies";
import type { Category, Condition, Location } from "../api/types";

export function useCategories() {
  return useQuery<{ categories: Category[] }>({ queryKey: ["categories"], queryFn: categoriesApi.list });
}

export function useLocations() {
  return useQuery<{ locations: Location[] }>({ queryKey: ["locations"], queryFn: locationsApi.list });
}

export function useConditions() {
  return useQuery<{ conditions: Condition[] }>({ queryKey: ["conditions"], queryFn: conditionsApi.list });
}
