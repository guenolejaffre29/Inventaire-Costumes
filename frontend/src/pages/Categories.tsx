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
      deleteWarning="Les costumes rangés dans cette catégorie n'auront plus de catégorie, et ses sous-catégories passeront au premier niveau."
    />
  );
}
