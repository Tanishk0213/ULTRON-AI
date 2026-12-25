const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("pilot", {
  level: (fn) => ipcRenderer.on("ultron:level", (_, level) => fn(level)),
  transcript: (fn) => ipcRenderer.on("ultron:transcript", (_, text) => fn(text)),
  send: (op, data) => ipcRenderer.invoke("ultron:action", op, data),
  watch: (fn) => ipcRenderer.on("ultron:event", (_, data) => fn(data)),
});
