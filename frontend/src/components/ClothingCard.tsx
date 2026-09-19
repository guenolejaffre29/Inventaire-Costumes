import { Link } from "react-router-dom";
import type { ClothingItem } from "../api/types";
import { Badge, Card } from "./ui";

export function ClothingCard({ item }: { item: ClothingItem }) {
  const details = [item.category?.name, item.size && `Taille ${item.size}`, item.color].filter(Boolean);

  return (
    <Link to={`/clothes/${item.id}`} className="block">
      <Card className="px-4 py-3 flex items-center justify-between gap-3 hover:border-brand-400 transition-colors">
        <div className="min-w-0">
          <h3 className="font-semibold leading-snug truncate">{item.name}</h3>
          <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
            {item.reference}
            {details.length > 0 && ` · ${details.join(" · ")}`}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className={`text-sm ${item.availableQuantity <= 2 ? "text-amber-600 dark:text-amber-400 font-medium" : "text-gray-600 dark:text-gray-300"}`}
          >
            Disponible : {item.availableQuantity}/{item.quantity}
          </span>
          {item.activeLoans.length > 0 && (
            <Badge tone="amber">
              {item.activeLoans.length} emprunté{item.activeLoans.length > 1 ? "s" : ""}
            </Badge>
          )}
        </div>
      </Card>
    </Link>
  );
}
