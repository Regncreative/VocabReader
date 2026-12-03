import path from "node:path";

/**
 * Uygulamanın tüm yerel verisi tek bir klasörde durur:
 *   data/vocab-reader.db   → SQLite veritabanı
 *   data/pdfs/             → yüklenen PDF dosyaları
 *
 * Yedekleme = bu klasörü kopyalamak. VOCAB_DATA_DIR ile başka bir yere taşınabilir.
 * prisma.config.ts aynı kuralı CLI için uygular.
 */
export function getDataDir(): string {
  return process.env.VOCAB_DATA_DIR
    ? path.resolve(process.env.VOCAB_DATA_DIR)
    : path.join(process.cwd(), "data");
}

export function getDatabaseFile(): string {
  return path.join(getDataDir(), "vocab-reader.db");
}

export function getPdfDir(): string {
  return path.join(getDataDir(), "pdfs");
}
