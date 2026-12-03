// Masaüstü uygulaması için üretim paketi hazırlar.
//
//   node scripts/build-desktop.mjs            → .desktop/ klasörünü hazırlar (sunucu + Node çalışma zamanı)
//   node scripts/build-desktop.mjs --package  → ayrıca Windows kurulum dosyası üretir (dist-desktop/)
//
// Yapı:
//   .desktop/server/   Next.js "standalone" sunucusu (server.js) + static + public + migration'lar
//   .desktop/runtime/  Sunucuyu çalıştıran Node.js (better-sqlite3 bu sürüm için derlenmiştir)
//
// Not: Geliştirme sunucusu çalışırken derleme almayın (çalışan sunucu bozulabilir).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, ".desktop");
const serverOut = path.join(out, "server");
const runtimeOut = path.join(out, "runtime");
const pack = process.argv.includes("--package");

function run(cmd, args, env = {}) {
  console.log(`\n> ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`Komut başarısız oldu (${r.status}).`);
    process.exit(r.status ?? 1);
  }
}

function copyDir(from, to) {
  fs.cpSync(from, to, { recursive: true, dereference: true });
}

// --skip-build: mevcut .desktop/ ile yalnızca kurulum dosyasını üret
const skipBuild = process.argv.includes("--skip-build") && fs.existsSync(path.join(serverOut, "server.js"));

function prepare() {
// 1) Bağımsız Next.js sunucusu
run("npx", ["next", "build"], { VOCAB_STANDALONE: "1", NEXT_TELEMETRY_DISABLED: "1" });

const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error(".next/standalone/server.js bulunamadı.");
  process.exit(1);
}

// 2) .desktop/server
fs.rmSync(out, { recursive: true, force: true });
copyDir(standalone, serverOut);
copyDir(path.join(root, ".next", "static"), path.join(serverOut, ".next", "static"));
copyDir(path.join(root, "public"), path.join(serverOut, "public"));
copyDir(path.join(root, "prisma", "migrations"), path.join(serverOut, "prisma", "migrations"));

// Kişisel veri pakete girmesin (izleme yanlışlıkla kopyaladıysa temizle ve doğrula)
for (const p of ["data", ".env", ".env.local", "tests"]) fs.rmSync(path.join(serverOut, p), { recursive: true, force: true });
const leaks = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (/\.(db|db-wal|db-shm)$/i.test(e.name) || (dir.endsWith(path.join("data", "pdfs")) && e.name.endsWith(".pdf"))) leaks.push(full);
  }
})(serverOut);
if (leaks.length) {
  console.error("Pakette kişisel veri dosyası bulundu, durduruldu:\n" + leaks.join("\n"));
  process.exit(1);
}

// 3) Node.js çalışma zamanı (bu derlemeyi yapan Node ile aynı sürüm → native modül uyumlu)
fs.mkdirSync(runtimeOut, { recursive: true });
const nodeName = process.platform === "win32" ? "node.exe" : "node";
fs.copyFileSync(process.execPath, path.join(runtimeOut, nodeName));
fs.writeFileSync(path.join(runtimeOut, "VERSION"), process.version);

// 4) Duman testi: native SQLite modülü bu çalışma zamanıyla yükleniyor mu?
const smoke = spawnSync(
  path.join(runtimeOut, nodeName),
  ["-e", "const D=require('better-sqlite3');new D(':memory:').prepare('select 1').get();console.log('sqlite ok')"],
  { cwd: serverOut, encoding: "utf8" },
);
if (smoke.status !== 0 || !smoke.stdout.includes("sqlite ok")) {
  console.error("better-sqlite3 paketlenen Node ile yüklenemedi:\n" + smoke.stderr);
  process.exit(1);
}

}

if (!skipBuild) prepare();

const size = (dir) => {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) n += fs.statSync(path.join(e.parentPath ?? e.path, e.name)).size;
  }
  return n;
};
console.log(`\nHazır: .desktop/ (sunucu ${(size(serverOut) / 1e6).toFixed(0)} MB, Node ${process.version})`);

// 5) Kurulum dosyası
if (pack) {
  // NSIS 260 karakter yol sınırına takılır: proje yolu uzunsa geçici bir sürücü harfi (subst) kullan
  let cwd = root;
  let drive = null;
  if (process.platform === "win32" && root.length > 100) {
    drive = "ZYXWVUTSRQPONMLKJIHG".split("").find((l) => !fs.existsSync(`${l}:\\`));
    if (drive && spawnSync("subst", [`${drive}:`, root]).status === 0) cwd = `${drive}:\\`;
    else drive = null;
  }
  try {
    console.log(`\n> electron-builder (${cwd})`);
    const r = spawnSync("npx", ["electron-builder", "--win", "nsis", "--x64", "--publish", "never"], {
      cwd,
      stdio: "inherit",
      shell: true,
    });
    if (r.status !== 0) process.exitCode = r.status ?? 1;
  } finally {
    if (drive) spawnSync("subst", [`${drive}:`, "/d"]);
  }
  if (process.exitCode) {
    console.error("Kurulum dosyası üretilemedi.");
    process.exit(process.exitCode);
  }
  console.log("\nKurulum dosyası: dist-desktop/");
}
