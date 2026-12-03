import path from "node:path";
import type { NextConfig } from "next";

// Masaüstü paketi (scripts/build-desktop.mjs) bağımsız çalışan bir sunucu üretir
const standalone = process.env.VOCAB_STANDALONE === "1";

const nextConfig: NextConfig = {
  ...(standalone
    ? {
        output: "standalone" as const,
        // Kişisel veri, testler ve paket çıktıları sunucu paketine asla girmesin
        outputFileTracingExcludes: {
          "**": ["./data/**/*", "./tests/**/*", "./dist-desktop/**/*", "./.desktop/**/*", "./desktop/**/*"],
        },
        // pdf.js Node'da worker dosyasını dinamik yükler; izleme bunu kendiliğinden bulamaz
        outputFileTracingIncludes: {
          "**": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
        },
      }
    : {}),
  cacheComponents: true,
  partialPrefetching: true,
  // Geliştirme göstergesi sol alttaki panel düğmesinin üstüne binmesin.
  devIndicators: { position: "bottom-right" },
  // Native SQLite sürücüsü bundle'a alınmaz, Node tarafından doğrudan yüklenir.
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3", "pdfjs-dist"],
  turbopack: {
    // Üst klasörlerdeki başka lockfile'lar proje kökü sanılmasın.
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
