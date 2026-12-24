import "dotenv/config";
import { createPrismaClient } from "@/lib/db";
import { loadValidatedCatalogue, seedCatalogue } from "@/server/catalogue-seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = createPrismaClient(url);
  try {
    const data = loadValidatedCatalogue();
    const summary = await seedCatalogue(db, data);
    console.log(
      `Seeded ${summary.products} products, ${summary.ingredients} ingredients, ` +
        `${summary.brands} brands (${summary.pricesAdded} new price observations).`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
