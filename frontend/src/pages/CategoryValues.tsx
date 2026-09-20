import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchCategoryValues, type CategoryValueEntry } from "../api/taxonomies";
import { Card, EmptyState, Spinner } from "../components/ui";
import { useCategories } from "../hooks/useTaxonomies";
import { flattenTree } from "../lib/tree";

function formatEuros(value: number): string {
  return `${value.toFixed(2)} €`;
}

/**
 * Valeur estimée de l'inventaire, ventilée par catégorie. « Valeur estimée » d'une pièce
 * s'entend par exemplaire : la valeur affichée ici est donc prix unitaire × quantité, et
 * évolue avec le stock (voir la fiche d'un costume).
 */
export default function CategoryValues() {
  const { data: categoriesData, isLoading: isLoadingCategories } = useCategories();
  const { data: valuesData, isLoading: isLoadingValues } = useQuery({
    queryKey: ["categories", "values"],
    queryFn: fetchCategoryValues,
  });

  const isLoading = isLoadingCategories || isLoadingValues;
  const categoryOptions = flattenTree(categoriesData?.categories ?? []);
  const valueById = new Map((valuesData?.values ?? []).map((v) => [v.categoryId, v]));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Valeur de l'inventaire</h1>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {!isLoading && valuesData && (
        <>
          <Card className="p-4 md:p-6 flex items-center justify-between">
            <span className="font-semibold">Valeur totale de l'inventaire</span>
            <span className="text-xl font-semibold text-brand-600">{formatEuros(valuesData.grandTotal)}</span>
          </Card>

          {categoryOptions.length === 0 ? (
            <EmptyState icon="📂" title="Aucune catégorie" description="Créez des catégories pour voir leur valeur ici." />
          ) : (
            <Card className="p-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
                    <th className="py-2 font-medium">Catégorie</th>
                    <th className="py-2 font-medium text-right">Valeur propre</th>
                    <th className="py-2 font-medium text-right">Valeur cumulée</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {categoryOptions.map(({ node, depth }) => {
                    const entry: CategoryValueEntry | undefined = valueById.get(node.id);
                    const hasOwnItems = (entry?.directItemCount ?? 0) > 0;
                    return (
                      <tr key={node.id}>
                        <td className="py-2">
                          <Link
                            to={`/par-categorie?categoryId=${node.id}`}
                            className="hover:text-brand-600"
                            style={{ paddingLeft: `${depth * 1.25}rem` }}
                          >
                            {depth > 0 && <span className="text-gray-400">— </span>}
                            {node.name}
                          </Link>
                        </td>
                        <td className="py-2 text-right text-gray-700 dark:text-gray-300">
                          {hasOwnItems ? formatEuros(entry!.directValue) : "—"}
                        </td>
                        <td className="py-2 text-right font-medium">{formatEuros(entry?.totalValue ?? 0)}</td>
                      </tr>
                    );
                  })}
                  {valuesData.uncategorized.itemCount > 0 && (
                    <tr>
                      <td className="py-2 text-gray-500 dark:text-gray-400">Sans catégorie</td>
                      <td className="py-2 text-right text-gray-700 dark:text-gray-300">
                        {formatEuros(valuesData.uncategorized.value)}
                      </td>
                      <td className="py-2 text-right font-medium">{formatEuros(valuesData.uncategorized.value)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {(valuesData.values.some((v) => v.totalUnpricedCount > 0) || valuesData.uncategorized.unpricedCount > 0) && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
                  Les pièces sans valeur estimée renseignée comptent pour 0 € dans ces totaux.
                </p>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
