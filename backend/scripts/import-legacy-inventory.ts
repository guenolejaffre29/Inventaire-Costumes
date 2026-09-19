/**
 * Import ponctuel des données réelles fournies par l'utilisateur (deux classeurs Excel
 * "Inventaire gars"/"Inventaire filles"), déjà nettoyées dans legacy-inventory-data.json.
 *
 * Usage : DATABASE_URL=... COOKIE_SECRET=... CORS_ORIGIN=... \
 *         npx tsx scripts/import-legacy-inventory.ts admin@example.com "Nom Admin"
 *
 * Crée le compte admin s'il n'existe pas encore (avec un code de connexion à usage unique,
 * affiché une seule fois), puis importe les catégories (Garçons/Filles > feuille d'origine)
 * et les articles. Idempotent : si le compte a déjà des vêtements, l'import est ignoré.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { generateUnusablePasswordHash } from "../src/lib/password.js";
import { seedDefaultsForUser } from "../src/lib/defaults.js";
import { buildReference } from "../src/lib/reference.js";
import { issueConnectionCode } from "../src/modules/auth/service.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

interface LegacyItem {
  name: string;
  code: string | null;
  quantity: number;
  estimatedValue: number | null;
  description: string | null;
}

interface LegacySheet {
  gender: "Garçons" | "Filles";
  sheet: string;
  items: LegacyItem[];
}

async function main() {
  const [email, displayName] = process.argv.slice(2);
  if (!email || !displayName) {
    console.error('Usage: npx tsx scripts/import-legacy-inventory.ts <email> "<Nom affiché>"');
    process.exit(1);
  }

  const data: LegacySheet[] = JSON.parse(
    readFileSync(join(__dirname, "legacy-inventory-data.json"), "utf-8"),
  );

  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        displayName,
        role: "admin",
        passwordHash: await generateUnusablePasswordHash(),
        activatedAt: null,
      },
    });
    await seedDefaultsForUser(prisma, user.id);
    const activationCode = await issueConnectionCode(prisma, user.id, "initial_activation", null);
    console.log(`Compte créé : ${email}`);
    console.log(`Code d'activation (48h, affiché une seule fois) : ${activationCode}`);
  } else {
    console.log(`Compte existant réutilisé : ${email}`);
  }

  const existingItemsCount = await prisma.clothingItem.count({ where: { userId: user.id } });
  if (existingItemsCount > 0) {
    console.log(
      `Ce compte a déjà ${existingItemsCount} vêtement(s) : import ignoré pour éviter les doublons.`,
    );
    return;
  }

  const genderCategoryIds = new Map<string, string>();
  for (const gender of ["Garçons", "Filles"] as const) {
    const category = await prisma.category.create({
      data: { userId: user.id, name: gender, position: gender === "Garçons" ? 0 : 1 },
    });
    genderCategoryIds.set(gender, category.id);
  }

  const usedReferences = new Set<string>();
  let totalItems = 0;
  let totalQuantity = 0;
  let sheetPosition = 0;

  for (const sheet of data) {
    const parentId = genderCategoryIds.get(sheet.gender)!;
    const sheetCategory = await prisma.category.create({
      data: { userId: user.id, name: sheet.sheet, parentId, position: sheetPosition++ },
    });

    for (const item of sheet.items) {
      let reference: string;
      if (item.code) {
        reference = item.code;
        let suffix = 2;
        while (usedReferences.has(reference)) {
          reference = `${item.code}-${suffix}`;
          suffix += 1;
        }
      } else {
        reference = buildReference(item.name, usedReferences);
      }
      usedReferences.add(reference);

      const created = await prisma.clothingItem.create({
        data: {
          userId: user.id,
          reference,
          name: item.name,
          categoryId: sheetCategory.id,
          quantity: item.quantity,
          estimatedValue: item.estimatedValue,
          description: item.description,
        },
      });

      if (created.quantity > 0) {
        await prisma.inventoryMovement.create({
          data: {
            clothingItemId: created.id,
            userId: user.id,
            delta: created.quantity,
            reason: "Import de l'inventaire existant",
          },
        });
      }

      totalItems += 1;
      totalQuantity += item.quantity;
    }
  }

  await prisma.activityLog.create({
    data: {
      userId: user.id,
      entityType: "clothing_item",
      entityId: user.id,
      action: "create",
      summary: `Import initial : ${totalItems} vêtements (${totalQuantity} pièces) depuis les classeurs Excel existants`,
    },
  });

  console.log(`Import terminé : ${totalItems} vêtements créés, ${totalQuantity} pièces au total.`);
  const flagged = data.flatMap((s) => s.items.filter((i) => i.quantity === 0));
  if (flagged.length > 0) {
    console.log(`\n⚠ ${flagged.length} article(s) importés à quantité 0 (donnée ambiguë dans le classeur d'origine, à vérifier) :`);
    for (const item of flagged) {
      console.log(`  - ${item.name}${item.description ? ` (${item.description})` : ""}`);
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
