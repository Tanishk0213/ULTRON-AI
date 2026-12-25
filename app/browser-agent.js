// Background Browser Agent powered by Chrome DevTools Protocol (CDP).
// Uses an isolated Chrome/Edge instance and WebSocket CDP commands so web tasks
// (YouTube autoplay, Google search, Gmail, clicking/typing) run with a 100%
// separate virtual mouse & keyboard — NEVER moving the user's real OS mouse.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const WebSocket = require("ws");

const DEFAULT_PORT = 9223;

function findBrowser() {
  if (process.platform === "win32") {
    const roots = [
      process.env.ProgramFiles,
      process.env["ProgramFiles(x86)"],
      process.env.LOCALAPPDATA,
    ].filter(Boolean);
    for (const root of roots) {
      const chrome = path.join(root, "Google", "Chrome", "Application", "chrome.exe");
      if (fs.existsSync(chrome)) return chrome;
    }
    for (const root of roots) {
      const edge = path.join(root, "Microsoft", "Edge", "Application", "msedge.exe");
      if (fs.existsSync(edge)) return edge;
    }
  } else if (process.platform === "darwin") {
    const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    if (fs.existsSync(macChrome)) return macChrome;
  }
  return null;
}

class CDPClient {
  constructor(wsUrl, { WebSocketImpl = WebSocket } = {}) {
    this.wsUrl = wsUrl;
    this.WebSocketImpl = WebSocketImpl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  connect(timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const ws = new this.WebSocketImpl(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => {
        ws.terminate?.();
        reject(Error("CDP connection timed out."));
      }, timeoutMs);
      ws.once("open", () => {
        clearTimeout(timer);
        resolve();
      });
      ws.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      ws.on("message", (raw) => {
        let msg;
        try {
          msg = JSON.parse(String(raw));
        } catch {
          return;
        }
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.error) entry.reject(Error(msg.error.message || "CDP error"));
        else entry.resolve(msg.result);
      });
      ws.once("close", () => {
        for (const entry of this.pending.values()) {
          entry.reject(Error("CDP socket closed."));
        }
        this.pending.clear();
      });
    });
  }

  send(method, params = {}, timeoutMs = 15000) {
    if (!this.ws || this.ws.readyState !== 1) {
      return Promise.reject(Error("CDP socket is not open."));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(Error("CDP command timed out: " + method));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (res) => {
          clearTimeout(timer);
          resolve(res);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res?.exceptionDetails) {
      throw Error(res.exceptionDetails.text || "Page script failed.");
    }
    return res?.result?.value;
  }

  async navigate(url) {
    await this.send("Page.enable");
    return this.send("Page.navigate", { url });
  }

  async virtualClick(x, y) {
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: Math.round(x),
      y: Math.round(y),
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      button: "left",
      clickCount: 1,
      x: Math.round(x),
      y: Math.round(y),
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      button: "left",
      clickCount: 1,
      x: Math.round(x),
      y: Math.round(y),
    });
  }

  async virtualType(text) {
    for (const char of String(text)) {
      await this.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        text: char,
      });
      await this.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        text: char,
      });
    }
  }

  close() {
    try {
      this.ws?.close();
    } catch {}
    this.ws = null;
  }
}

class BrowserAgent {
  constructor({
    port = DEFAULT_PORT,
    profileDir = null,
    fetchImpl = fetch,
    findExe = findBrowser,
    spawnImpl = spawn,
    delay = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  } = {}) {
    this.port = port;
    this.profileDir = profileDir;
    this.fetchImpl = fetchImpl;
    this.findExe = findExe;
    this.spawnImpl = spawnImpl;
    this.delay = delay;
  }

  async listTargets() {
    const res = await this.fetchImpl(`http://127.0.0.1:${this.port}/json/list`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) throw Error("Debug port returned " + res.status);
    return res.json();
  }

  async ensureRunning() {
    try {
      await this.listTargets();
      return true;
    } catch {
      const exe = this.findExe();
      if (!exe) throw Error("No Chrome or Edge browser found.");
      const args = [
        `--remote-debugging-port=${this.port}`,
        "--remote-allow-origins=*",
        "--no-first-run",
        "--no-default-browser-check",
        "--autoplay-policy=no-user-gesture-required",
      ];
      if (this.profileDir) {
        fs.mkdirSync(this.profileDir, { recursive: true });
        args.push(`--user-data-dir=${this.profileDir}`);
      }
      args.push("about:blank");
      const child = this.spawnImpl(exe, args, {
        detached: true,
        stdio: "ignore",
      });
      child.unref?.();
      for (let i = 0; i < 25; i++) {
        await this.delay(250);
        try {
          await this.listTargets();
          return true;
        } catch {}
      }
      throw Error("Browser debug port did not start in time.");
    }
  }

  async openTab(url) {
    await this.ensureRunning();
    const res = await this.fetchImpl(
      `http://127.0.0.1:${this.port}/json/new?${encodeURIComponent(url)}`,
      { method: "PUT", signal: AbortSignal.timeout(3000) },
    );
    if (res.ok) return res.json();
    const list = await this.listTargets();
    const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (!page) throw Error("No browser tab available.");
    const cdp = new CDPClient(page.webSocketDebuggerUrl);
    await cdp.connect();
    try {
      await cdp.navigate(url);
    } finally {
      cdp.close();
    }
    return page;
  }

  // Opens YouTube search in ULTRON's dedicated browser and clicks the first video
  // using virtual CDP input — ZERO movement of the user's real OS mouse.
  async playYouTube(query) {
    const searchUrl =
      "https://www.youtube.com/results?search_query=" + encodeURIComponent(query);
    const tab = await this.openTab(searchUrl);
    const cdp = new CDPClient(tab.webSocketDebuggerUrl);
    await cdp.connect();
    try {
      let title = null;
      for (let i = 0; i < 20; i++) {
        await this.delay(500);
        const info = await cdp.evaluate(`(() => {
          const a = document.querySelector('ytd-video-renderer a#video-title');
          if (!a || !a.href) return null;
          const r = a.getBoundingClientRect();
          return {
            title: (a.textContent || a.title || '').trim(),
            href: a.href,
            x: r.left + r.width / 2,
            y: r.top + r.height / 2,
            visible: r.width > 0 && r.height > 0,
          };
        })()`).catch(() => null);
        if (info?.href) {
          title = info.title || query;
          if (info.visible) {
            await cdp.virtualClick(info.x, info.y);
          } else {
            await cdp.navigate(info.href);
          }
          break;
        }
      }
      return title
        ? `Playing "${title}" on YouTube (virtual cursor — your mouse is free!).`
        : `Opened YouTube search for "${query}" (virtual browser).`;
    } finally {
      cdp.close();
    }
  }
}

module.exports = { BrowserAgent, CDPClient, findBrowser, DEFAULT_PORT };
