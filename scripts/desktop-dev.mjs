// Masaüstü penceresini çalışan geliştirme sunucusuna bağlar (npm run dev ayrı açık olmalı).
//   npm run dev          (bir terminalde)
//   npm run desktop:dev  (başka bir terminalde)
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const electron = require("electron"); // electron paketinin çalıştırılabilir dosya yolu
const url = process.env.VOCAB_DESKTOP_URL || "http://127.0.0.1:3000";
const child = spawn(electron, ["."], { stdio: "inherit", env: { ...process.env, VOCAB_DESKTOP_URL: url } });
child.on("exit", (code) => process.exit(code ?? 0));
