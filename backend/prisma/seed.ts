import { PrismaClient } from "@prisma/client";
import { generateUnusablePasswordHash } from "../src/lib/password.js";
import { issueConnectionCode } from "../src/modules/auth/service.js";
import { seedDefaultsForUser } from "../src/lib/defaults.js";
import { buildReference } from "../src/lib/reference.js";

const prisma = new PrismaClient();

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
const ADMIN_NAME = process.env.SEED_ADMIN_NAME ?? "Administrateur";

const DEMO_ITEMS = [
  { name: "T-shirt Nike noir", category: "T-shirts", brand: "Nike", size: "M", color: "Noir", condition: "Très bon état", quantity: 2, estimatedValue: 15 },
  { name: "Jean Levi's bleu", category: "Jeans", brand: "Levi's", size: "42", color: "Bleu", condition: "Bon état", quantity: 1, estimatedValue: 35 },
  { name: "Sweat Adidas gris", category: "Sweats", brand: "Adidas", size: "L", color: "Gris", condition: "Comme neuf", quantity: 1, estimatedValue: 25 },
  { name: "Veste Carhartt marron", category: "Vestes", brand: "Carhartt", size: "L", color: "Marron", condition: "Bon état", quantity: 1, estimatedValue: 60 },
];

async function main() {
  let admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } });

  if (!admin) {
    admin = await prisma.user.create({
      data: {
        email: ADMIN_EMAIL,
        displayName: ADMIN_NAME,
        role: "admin",
        passwordHash: await generateUnusablePasswordHash(),
        activatedAt: null,
      },
    });
    await seedDefaultsForUser(prisma, admin.id);

    // Ce premier compte admin n'a personne pour lui délivrer un code : le script de seed
    // joue ce rôle une seule fois, exactement comme le ferait un admin depuis l'application.
    const activationCode = await issueConnectionCode(prisma, admin.id, "initial_activation", null);

    console.log("Compte administrateur créé :");
    console.log(`  Email            : ${ADMIN_EMAIL}`);
    console.log(`  Code d'activation: ${activationCode}`);
    console.log("  Utilisez-le sur la page /activate pour définir votre mot de passe (valable 48h).");
  } else {
    console.log(`Le compte admin ${ADMIN_EMAIL} existe déjà, seed ignoré pour cet utilisateur.`);
  }

  const existingItemsCount = await prisma.clothingItem.count({ where: { userId: admin.id } });
  if (existingItemsCount > 0) {
    console.log("Des vêtements existent déjà pour cet utilisateur, données de démonstration non ré-injectées.");
    return;
  }

  const categories = await prisma.category.findMany({ where: { userId: admin.id } });
  const conditions = await prisma.condition.findMany({ where: { userId: admin.id } });
  const existingReferences = new Set<string>();

  for (const demoItem of DEMO_ITEMS) {
    const brand = await prisma.brand.upsert({
      where: { userId_name: { userId: admin.id, name: demoItem.brand } },
      update: {},
      create: { userId: admin.id, name: demoItem.brand },
    });
    const reference = buildReference(demoItem.name, existingReferences);
    existingReferences.add(reference);

    await prisma.clothingItem.create({
      data: {
        userId: admin.id,
        reference,
        name: demoItem.name,
        categoryId: categories.find((c) => c.name === demoItem.category)?.id,
        brandId: brand.id,
        size: demoItem.size,
        color: demoItem.color,
        conditionId: conditions.find((c) => c.name === demoItem.condition)?.id,
        quantity: demoItem.quantity,
        estimatedValue: demoItem.estimatedValue,
        description: "Donnée de démonstration — à supprimer librement.",
      },
    });
  }

  console.log(`${DEMO_ITEMS.length} vêtements de démonstration créés.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
