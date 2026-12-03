// Yeni sürüm yayınlar: kurulum dosyasını üretir ve GitHub Releases'e yükler.
// Kurulu uygulamalar bu sürümü otomatik bulur ve günceller (electron-updater, latest.yml).
//
//   1) package.json'daki "version"ı artırın (ör. 0.1.0 → 0.2.0)
//   2) npm run desktop:release            (gh CLI ile oturum açık olmalı)
//
// --skip-build: mevcut .desktop/ ile yalnızca kurulum + yükleme yapar.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const tag = `v${version}`;
const dist = path.join(root, "dist-desktop");

function run(cmd, args, shell = process.platform === "win32") {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// Aynı etiket zaten yayımlandıysa dur (kurulu uygulamalar sürüm numarasıyla karşılaştırır)
const exists = spawnSync("gh", ["release", "view", tag], { cwd: root, stdio: "ignore", shell: true });
if (exists.status === 0) {
  console.error(`${tag} zaten yayımlanmış. package.json'da sürümü artırın.`);
  process.exit(1);
}

const args = ["scripts/build-desktop.mjs", "--package"];
if (process.argv.includes("--skip-build")) args.push("--skip-build");
run(process.execPath, args, false); // Node yolunda boşluk olabilir ("Program Files"): kabuk kullanma

const installer = `Vocab-Reader-Setup-${version}.exe`;
const files = [installer, `${installer}.blockmap`, "latest.yml"].map((f) => path.join(dist, f));
for (const f of files) {
  if (!fs.existsSync(f)) {
    console.error(`Bulunamadı: ${path.relative(root, f)}`);
    process.exit(1);
  }
}

const notes = process.env.RELEASE_NOTES || `Vocab Reader ${version} for Windows. Download \`${installer}\` and run it.`;
run("gh", ["release", "create", tag, ...files.map((f) => `"${f}"`), "--title", `"Vocab Reader ${version}"`, "--notes", `"${notes}"`]);
console.log(`\nYayımlandı: ${tag}`);
