import { categoriesApi } from "../api/taxonomies";
import { TreeManager } from "../components/TreeManager";
import type { Category } from "../api/types";

export default function Categories() {
  return (
    <TreeManager<Category>
      title="Catégories"
      emptyLabel="Aucune catégorie pour l'instant."
      queryKey="categories"
      api={categoriesApi}
    />
  );
}
