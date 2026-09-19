-- CreateTable
CREATE TABLE "loans" (
    "id" TEXT NOT NULL,
    "clothing_item_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "borrower_name" TEXT NOT NULL,
    "lent_at" TIMESTAMP(3) NOT NULL,
    "returned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "loans_user_id_borrower_name_idx" ON "loans"("user_id", "borrower_name");

-- CreateIndex
CREATE INDEX "loans_clothing_item_id_idx" ON "loans"("clothing_item_id");

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_clothing_item_id_fkey" FOREIGN KEY ("clothing_item_id") REFERENCES "clothing_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
