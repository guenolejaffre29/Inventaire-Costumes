-- Mode inventaire : comptages en attente, indépendants de l'inventaire principal.
-- Nouvelle table uniquement : aucune donnée existante n'est modifiée.
CREATE TABLE "inventory_counts" (
    "id" TEXT NOT NULL,
    "clothing_item_id" TEXT NOT NULL,
    "counted_quantity" INTEGER NOT NULL,
    "active_loans_at_count" INTEGER NOT NULL,
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_counts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "inventory_counts_clothing_item_id_key" ON "inventory_counts"("clothing_item_id");

ALTER TABLE "inventory_counts" ADD CONSTRAINT "inventory_counts_clothing_item_id_fkey" FOREIGN KEY ("clothing_item_id") REFERENCES "clothing_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "inventory_counts" ADD CONSTRAINT "inventory_counts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
