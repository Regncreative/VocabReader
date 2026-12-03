// pdf.js'in tarayıcıda ihtiyaç duyduğu dosyaları (worker, cmap, standart fontlar, wasm
// çözücüler) public/pdfjs altına kopyalar. Böylece okuyucu CDN'e ihtiyaç duymadan,
// internetsiz çalışır ve sürüm her zaman yüklü pdfjs-dist ile birebir aynı olur.
// npm install sonrasında (postinstall) otomatik çalışır.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "node_modules", "pdfjs-dist");
const dest = path.join(root, "public", "pdfjs");

if (!fs.existsSync(src)) {
  console.warn("[pdfjs] pdfjs-dist bulunamadı, kopyalama atlandı.");
  process.exit(0);
}

fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });

fs.copyFileSync(path.join(src, "build", "pdf.worker.min.mjs"), path.join(dest, "pdf.worker.min.mjs"));
for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  const from = path.join(src, dir);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(dest, dir), { recursive: true });
}

const { version } = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8"));
fs.writeFileSync(path.join(dest, "VERSION"), `${version}\n`);
console.log(`[pdfjs] ${version} varlıkları public/pdfjs altına kopyalandı.`);
