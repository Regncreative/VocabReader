// Sayfaya yalnızca masaüstüne özgü iki küçük işlev açılır (Node erişimi verilmez).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("vocabDesktop", {
  isDesktop: true,
  openDataFolder: () => ipcRenderer.invoke("vocab:open-data-folder"),
  info: () => ipcRenderer.invoke("vocab:info"),
});
