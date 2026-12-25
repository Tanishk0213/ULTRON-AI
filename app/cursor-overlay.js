// Click-through ULTRON glowing virtual cursor overlay (inspired by SkyDive/divemakeup).
// Shows where ULTRON is moving/drawing without ever stealing focus or intercepting clicks.
const { BrowserWindow } = require("electron");

class CursorOverlay {
  constructor() {
    this.win = null;
    this.size = 36;
  }

  ensure() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    this.win = new BrowserWindow({
      width: this.size,
      height: this.size,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      resizable: false,
      hasShadow: false,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: true },
    });
    this.win.setIgnoreMouseEvents(true, { forward: true });
    this.win.setAlwaysOnTop(true, "screen-saver");
    const html = `<!doctype html><html><body style="margin:0;overflow:hidden;background:transparent">
      <div style="width:28px;height:28px;margin:4px;border-radius:50%;
        border:2.5px solid #ff4937;
        background:radial-gradient(circle, rgba(255,73,55,0.45) 0%, rgba(255,73,55,0.08) 65%, transparent 72%);
        box-shadow:0 0 10px rgba(255,73,55,0.85);box-sizing:border-box"></div>
    </body></html>`;
    this.win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html)).catch(() => {});
    return this.win;
  }

  move(point) {
    try {
      const win = this.ensure();
      const half = Math.round(this.size / 2);
      win.setPosition(Math.round(point.x - half), Math.round(point.y - half), false);
      if (!win.isVisible()) win.showInactive();
    } catch {
      // Ignore overlay errors in headless/test environments.
    }
  }

  hide() {
    try {
      if (this.win && !this.win.isDestroyed() && this.win.isVisible()) this.win.hide();
    } catch {}
  }

  destroy() {
    try {
      if (this.win && !this.win.isDestroyed()) this.win.close();
    } catch {}
    this.win = null;
  }
}

module.exports = { CursorOverlay };
