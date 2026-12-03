// Vocab Reader — masaüstü kabuğu (Electron ana süreci).
//
// Uygulamanın kendisi değişmedi: Next.js sunucusu (.desktop/server/server.js) yerelde, yalnızca
// 127.0.0.1 üzerinde çalışır ve bu pencere onu gösterir. Sunucu, pakete gömülü Node.js ile ayrı bir
// süreçte koşar (better-sqlite3 o Node sürümü için derlidir; Electron sürümünden bağımsızdır).
//
// Veriler: %APPDATA%\Vocab Reader\data  (veritabanı + PDF'ler). Kaldırınca silinmez.
// Geliştirme: VOCAB_DESKTOP_URL=http://127.0.0.1:3000 ile sunucu başlatılmaz, o adres açılır.

const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const APP_NAME = "Vocab Reader";
const PREFERRED_PORT = 47615; // sabit port: tercihler (localStorage) her açılışta korunur
const DEV_URL = process.env.VOCAB_DESKTOP_URL || null;

app.setName(APP_NAME);
if (process.platform === "win32") app.setAppUserModelId("com.vocabreader.app");

// Tek örnek: ikinci kez açılırsa mevcut pencere öne gelir
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

// Test/taşınabilir kullanım için kullanıcı verisi klasörü değiştirilebilir
if (process.env.VOCAB_DESKTOP_USERDATA) app.setPath("userData", path.resolve(process.env.VOCAB_DESKTOP_USERDATA));
const userData = app.getPath("userData");
const dataDir = path.join(userData, "data");
const logDir = path.join(userData, "logs");
const stateFile = path.join(userData, "window-state.json");

/** Paketli uygulamada resources/, geliştirmede proje içindeki .desktop/ */
function resourcePath(...parts) {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..", ".desktop");
  return path.join(base, ...parts);
}

let mainWindow = null;
let splash = null;
let server = null;
let serverUrl = null;
let quitting = false;

// ---------------------------------------------------------------- sunucu

function freePort(preferred) {
  return new Promise((resolve) => {
    const tryListen = (port) => {
      const srv = net.createServer();
      srv.once("error", () => (port === 0 ? resolve(0) : tryListen(0)));
      srv.listen(port, "127.0.0.1", () => {
        const { port: p } = srv.address();
        srv.close(() => resolve(p));
      });
    };
    tryListen(preferred);
  });
}

function waitForServer(url, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) resolve();
        else retry();
      });
      req.on("error", retry);
      req.setTimeout(2000, () => req.destroy());
    };
    const retry = () => {
      if (quitting) return reject(new Error("quit"));
      if (Date.now() - started > timeoutMs) return reject(new Error("Sunucu zamanında başlamadı."));
      setTimeout(attempt, 250);
    };
    attempt();
  });
}

async function startServer() {
  if (DEV_URL) return DEV_URL;

  const serverDir = resourcePath("server");
  const nodeBin = resourcePath("runtime", process.platform === "win32" ? "node.exe" : "node");
  if (!fs.existsSync(path.join(serverDir, "server.js")) || !fs.existsSync(nodeBin)) {
    throw new Error(`Sunucu dosyaları bulunamadı (${serverDir}). Önce "npm run desktop:prepare" çalıştırın.`);
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(logDir, { recursive: true });
  const log = fs.createWriteStream(path.join(logDir, "server.log"), { flags: "w" });

  const port = await freePort(PREFERRED_PORT);
  server = spawn(nodeBin, ["server.js"], {
    cwd: serverDir,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      VOCAB_DATA_DIR: dataDir,
      VOCAB_DESKTOP: "1",
      NEXT_TELEMETRY_DISABLED: "1",
      ELECTRON_RUN_AS_NODE: undefined,
    },
  });
  server.stdout.pipe(log);
  server.stderr.pipe(log);
  server.on("exit", (code) => {
    server = null;
    if (quitting) return;
    dialog.showErrorBox(
      APP_NAME,
      `Uygulama sunucusu beklenmedik şekilde kapandı (kod ${code}).\n\nAyrıntılar: ${path.join(logDir, "server.log")}`,
    );
    app.quit();
  });

  const url = `http://127.0.0.1:${port}`;
  await waitForServer(url, 60_000);
  return url;
}

function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  try {
    s.kill();
  } catch {
    // zaten kapanmış
  }
}

// ---------------------------------------------------------------- otomatik güncelleme
//
// Kurulu sürüm GitHub Releases'teki en son sürümü denetler (açılıştan kısa süre sonra ve 6 saatte
// bir). Yeni sürüm arka planda iner; hazır olunca yeniden başlatma önerilir, "Sonra" denirse
// uygulama kapanırken kurulur. Veriler (%APPDATA%) güncellemeden etkilenmez.

let updater = null;
let manualCheck = false;
let updateLog = null;

function logUpdate(message) {
  try {
    updateLog ??= fs.createWriteStream(path.join(logDir, "updater.log"), { flags: "a" });
    updateLog.write(`[${new Date().toISOString()}] ${message}\n`);
  } catch {
    // günlük yazılamazsa önemli değil
  }
}

function setupAutoUpdate() {
  if (!app.isPackaged || DEV_URL || process.env.VOCAB_DISABLE_UPDATES === "1") return;
  try {
    ({ autoUpdater: updater } = require("electron-updater"));
  } catch (error) {
    logUpdate(`electron-updater yüklenemedi: ${error.message}`);
    return;
  }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.logger = { info: logUpdate, warn: logUpdate, error: logUpdate, debug: () => {} };

  updater.on("update-available", (info) => {
    logUpdate(`yeni sürüm bulundu: ${info.version}`);
    if (manualCheck && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: "info",
        title: APP_NAME,
        message: `Yeni sürüm bulundu: ${info.version}`,
        detail: "Arka planda indiriliyor; hazır olunca haber vereceğim.",
      });
    }
    manualCheck = false;
  });
  updater.on("update-not-available", () => {
    if (manualCheck && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: "info",
        title: APP_NAME,
        message: "Vocab Reader güncel.",
        detail: `Kullandığın sürüm: ${app.getVersion()}`,
      });
    }
    manualCheck = false;
  });
  updater.on("error", (error) => {
    logUpdate(`hata: ${error?.message ?? error}`);
    if (manualCheck && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: "warning",
        title: APP_NAME,
        message: "Güncellemeler denetlenemedi.",
        detail: "İnternet bağlantını kontrol edip tekrar dene.",
      });
    }
    manualCheck = false;
  });
  updater.on("update-downloaded", async (info) => {
    logUpdate(`indirildi: ${info.version}`);
    if (!mainWindow) return;
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: "info",
      title: APP_NAME,
      message: `Vocab Reader ${info.version} hazır`,
      detail: "Şimdi yeniden başlatıp güncelleyebilirsin. Sonra dersen uygulama kapanırken kurulur.",
      buttons: ["Yeniden başlat", "Sonra"],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) {
      quitting = true;
      stopServer();
      setImmediate(() => updater.quitAndInstall(true, true));
    }
  });

  const check = () => updater.checkForUpdates().catch((e) => logUpdate(`denetim başarısız: ${e.message}`));
  setTimeout(check, 8_000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

function checkForUpdatesManually() {
  if (!updater) {
    dialog.showMessageBox({
      type: "info",
      title: APP_NAME,
      message: "Otomatik güncelleme yalnızca kurulu sürümde çalışır.",
    });
    return;
  }
  manualCheck = true;
  updater.checkForUpdates().catch(() => {});
}

// ---------------------------------------------------------------- pencere durumu

function loadWindowState() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    if (typeof s.width === "number" && typeof s.height === "number") return s;
  } catch {
    // ilk açılış
  }
  return { width: 1400, height: 900, maximized: false };
}

function saveWindowState(win) {
  try {
    const maximized = win.isMaximized();
    const bounds = maximized ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(stateFile, JSON.stringify({ ...bounds, maximized }));
  } catch {
    // önemli değil
  }
}

// ---------------------------------------------------------------- pencereler

const background = () => (nativeTheme.shouldUseDarkColors ? "#100e1c" : "#faf9ff");

function createSplash() {
  splash = new BrowserWindow({
    width: 420,
    height: 300,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    show: false,
    transparent: false,
    backgroundColor: "#1a1442",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  splash.loadFile(path.join(__dirname, "splash.html"));
  splash.once("ready-to-show", () => splash && splash.show());
  splash.on("closed", () => (splash = null));
}

function isAppUrl(url) {
  return !!serverUrl && (url === serverUrl || url.startsWith(serverUrl + "/"));
}

function createMainWindow(url) {
  const state = loadWindowState();
  mainWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: APP_NAME,
    backgroundColor: background(),
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });
  if (state.maximized) mainWindow.maximize();

  // Uygulama dışındaki bağlantılar varsayılan tarayıcıda açılır
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    if (isAppUrl(target)) return { action: "allow" };
    if (/^https?:\/\//i.test(target)) shell.openExternal(target);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, target) => {
    if (isAppUrl(target)) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(target)) shell.openExternal(target);
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    if (splash) splash.close();
  });

  // Yalnızca belge/test: sayfaları sırayla açıp görüntülerini kaydeder, sonra kapanır.
  //   VOCAB_DESKTOP_CAPTURE_DIR=klasör  VOCAB_DESKTOP_CAPTURE_PAGES="ad=/yol;ad2=/yol2"
  if (process.env.VOCAB_DESKTOP_CAPTURE_DIR && process.env.VOCAB_DESKTOP_CAPTURE_PAGES) {
    const dir = process.env.VOCAB_DESKTOP_CAPTURE_DIR;
    const pages = process.env.VOCAB_DESKTOP_CAPTURE_PAGES.split(";").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i), p.slice(i + 1)];
    });
    mainWindow.setContentSize(1440, 900);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    mainWindow.webContents.once("did-finish-load", async () => {
      fs.mkdirSync(dir, { recursive: true });
      for (const [name, route] of pages) {
        const loaded = new Promise((r) => mainWindow.webContents.once("did-finish-load", r));
        mainWindow.loadURL(serverUrl + route);
        await loaded;
        await mainWindow.webContents.insertCSS("*,*::before,*::after{animation:none!important;transition:none!important}");
        await wait(Number(process.env.VOCAB_DESKTOP_CAPTURE_DELAY || 4500));
        mainWindow.show();
        mainWindow.focus();
        let image = null;
        for (let attempt = 0; attempt < 3 && !image; attempt++) {
          try {
            image = await mainWindow.webContents.capturePage();
          } catch {
            await wait(1500);
          }
        }
        if (image) fs.writeFileSync(path.join(dir, `${name}.png`), image.toPNG());
      }
      app.quit();
    });
  }

  // Yalnızca otomatik test: pencerenin görüntüsünü dosyaya yazar (VOCAB_DESKTOP_CAPTURE=yol.png)
  if (process.env.VOCAB_DESKTOP_CAPTURE) {
    mainWindow.webContents.once("did-finish-load", () => {
      setTimeout(async () => {
        if (!mainWindow) return;
        const image = await mainWindow.webContents.capturePage();
        fs.writeFileSync(process.env.VOCAB_DESKTOP_CAPTURE, image.toPNG());
      }, 4000);
    });
  }
  mainWindow.on("close", () => saveWindowState(mainWindow));
  mainWindow.on("closed", () => (mainWindow = null));
  mainWindow.loadURL(url);
}

function buildMenu() {
  const template = [
    {
      label: "Dosya",
      submenu: [
        { label: "Veri klasörünü aç", click: () => shell.openPath(dataDir) },
        { label: "Günlük dosyalarını aç", click: () => shell.openPath(logDir) },
        { type: "separator" },
        { label: "Güncellemeleri denetle…", click: checkForUpdatesManually },
        { label: `Sürüm ${app.getVersion()}`, enabled: false },
        { type: "separator" },
        { role: "quit", label: "Çıkış" },
      ],
    },
    {
      label: "Düzen",
      submenu: [
        { role: "undo", label: "Geri al" },
        { role: "redo", label: "Yinele" },
        { type: "separator" },
        { role: "cut", label: "Kes" },
        { role: "copy", label: "Kopyala" },
        { role: "paste", label: "Yapıştır" },
        { role: "selectAll", label: "Tümünü seç" },
      ],
    },
    {
      label: "Görünüm",
      submenu: [
        { role: "reload", label: "Yenile" },
        { role: "resetZoom", label: "Gerçek boyut" },
        { role: "zoomIn", label: "Yakınlaştır" },
        { role: "zoomOut", label: "Uzaklaştır" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Tam ekran" },
        ...(app.isPackaged ? [] : [{ role: "toggleDevTools", label: "Geliştirici araçları" }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------- yaşam döngüsü

ipcMain.handle("vocab:open-data-folder", () => shell.openPath(dataDir));
ipcMain.handle("vocab:info", () => ({ version: app.getVersion(), dataDir }));

app.on("second-instance", () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

app.whenReady().then(async () => {
  if (["light", "dark"].includes(process.env.VOCAB_DESKTOP_THEME)) nativeTheme.themeSource = process.env.VOCAB_DESKTOP_THEME;
  buildMenu();
  createSplash();
  try {
    serverUrl = await startServer();
    createMainWindow(serverUrl);
    setupAutoUpdate();
  } catch (error) {
    if (quitting) return;
    dialog.showErrorBox(APP_NAME, `Uygulama başlatılamadı.\n\n${error.message}\n\nGünlük: ${path.join(logDir, "server.log")}`);
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  quitting = true;
  stopServer();
});
process.on("exit", stopServer);
