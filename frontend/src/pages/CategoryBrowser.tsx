import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { listClothes } from "../api/clothes";
import { ClothingTable } from "../components/ClothingTable";
import { Button, Card, EmptyState, SelectField, Spinner } from "../components/ui";
import { useCategories } from "../hooks/useTaxonomies";
import { flattenTree } from "../lib/tree";

const PAGE_SIZE = 100;

export default function CategoryBrowser() {
  const [params, setParams] = useSearchParams();
  const categoryId = params.get("categoryId") ?? "";
  const page = Number(params.get("page") ?? "1");
  const { data: categoriesData } = useCategories();
  const categoryOptions = flattenTree(categoriesData?.categories ?? []);

  const { data, isLoading } = useQuery({
    queryKey: ["clothes", "by-category", categoryId, page],
    queryFn: () => listClothes({ categoryId, sortBy: "name", sortOrder: "asc", page, pageSize: PAGE_SIZE }),
    enabled: !!categoryId,
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const selectedCategoryName = categoryOptions.find((c) => c.node.id === categoryId)?.node.name ?? "la catégorie";
  // Conserve la catégorie et la page : le retour depuis une fiche retombe exactement sur cette liste.
  const backTo = `/par-categorie?${new URLSearchParams({ categoryId, ...(page > 1 ? { page: String(page) } : {}) })}`;

  function selectCategory(value: string) {
    setParams(value ? { categoryId: value } : {}, { replace: true });
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    setParams(next);
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Par catégorie</h1>

      <Card className="p-4">
        <SelectField label="Catégorie" value={categoryId} onChange={(e) => selectCategory(e.target.value)}>
          <option value="">Choisir une catégorie…</option>
          {categoryOptions.map(({ node, depth }) => (
            <option key={node.id} value={node.id}>
              {"— ".repeat(depth)}
              {node.name}
            </option>
          ))}
        </SelectField>
      </Card>

      {!categoryId && (
        <EmptyState
          icon="🗃️"
          title="Aucune catégorie sélectionnée"
          description="Choisissez une catégorie ci-dessus pour voir les costumes qu'elle contient."
        />
      )}

      {categoryId && isLoading && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}

      {categoryId && data && data.items.length === 0 && (
        <EmptyState icon="👕" title="Aucun costume dans cette catégorie" description="Cette catégorie ne contient aucun costume pour l'instant." />
      )}

      {categoryId && data && data.items.length > 0 && (
        <>
          <Card className="p-4 overflow-x-auto">
            <ClothingTable items={data.items} linkState={{ backTo: backTo, backLabel: selectedCategoryName }} />
          </Card>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 py-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                ← Précédent
              </Button>
              <span className="text-sm text-gray-500 dark:text-gray-400">
                Page {page} / {totalPages}
              </span>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => goToPage(page + 1)}>
                Suivant →
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
