import { Link } from "react-router-dom";
import type { ClothingItem } from "../api/types";
import type { BackOrigin } from "../lib/backOrigin";
import { Badge } from "./ui";

/** `linkState` est transmis aux liens vers les fiches : il permet à la fiche d'afficher un
 * retour explicite vers la liste d'où l'on vient (voir ClothingDetail). */
export function ClothingTable({ items, linkState }: { items: ClothingItem[]; linkState?: BackOrigin }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-800">
          <th className="py-2 pr-4 font-medium">Nom</th>
          <th className="py-2 pr-4 font-medium">Référence</th>
          <th className="py-2 pr-4 font-medium">Catégorie</th>
          <th className="py-2 pr-4 font-medium">État</th>
          <th className="py-2 pr-4 font-medium">Disponible</th>
          <th className="py-2 pr-4 font-medium">Prêté à</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr
            key={item.id}
            className="border-b border-gray-100 dark:border-gray-900 hover:bg-gray-50 dark:hover:bg-gray-900/60"
          >
            <td className="py-2 pr-4">
              <Link to={`/clothes/${item.id}`} state={linkState} className="font-medium hover:text-brand-600">
                {item.name}
              </Link>
            </td>
            <td className="py-2 pr-4 text-gray-500 dark:text-gray-400">{item.reference}</td>
            <td className="py-2 pr-4">{item.category?.name ?? "—"}</td>
            <td className="py-2 pr-4">{item.condition?.name ?? "—"}</td>
            <td className="py-2 pr-4 text-gray-900 dark:text-gray-100">
              {item.availableQuantity}/{item.quantity}
            </td>
            <td className="py-2 pr-4">
              {/* La colonne Disponible dit déjà « tout est là » : ici, seulement qui a quoi. */}
              {item.activeLoans.length === 0 ? (
                <span className="text-gray-400">—</span>
              ) : (
                <Badge tone="amber">{item.activeLoans.map((l) => l.borrowerName).join(", ")}</Badge>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
