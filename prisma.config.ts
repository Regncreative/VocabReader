import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma CLI (migrate, studio) için veritabanı konumu.
// Uygulama çalışırken aynı konum src/server/paths.ts tarafından hesaplanır.
// VOCAB_DATA_DIR verilirse (ör. testlerde) o klasör kullanılır.
const dataDir = process.env.VOCAB_DATA_DIR
  ? path.resolve(process.env.VOCAB_DATA_DIR)
  : path.join(process.cwd(), "data");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: `file:${path.join(dataDir, "vocab-reader.db")}` },
});
