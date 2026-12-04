// Classe la base visée par DATABASE_URL : vide, sans-historique ou migree.
import prismaPkg from "@prisma/client";

const { PrismaClient } = prismaPkg;
const prisma = new PrismaClient();

try {
  const rows = await prisma.$queryRawUnsafe(
    "SELECT table_name AS nom FROM information_schema.tables WHERE table_schema = DATABASE()",
  );
  const noms = rows.map((r) => String(r.nom).toLowerCase());
  const etat = noms.includes("_prisma_migrations")
    ? "migree"
    : noms.length > 0
      ? "sans-historique"
      : "vide";
  console.log(etat);
} catch {
  console.error("migrer : impossible de lire l'état de la base.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
