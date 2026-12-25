const test = require("node:test");
const assert = require("node:assert/strict");
const EventEmitter = require("node:events");
const { CDPClient, BrowserAgent } = require("../app/browser-agent");

class FakeWS extends EventEmitter {
  constructor() {
    super();
    this.readyState = 1;
    this.sent = [];
    queueMicrotask(() => this.emit("open"));
  }
  send(raw) {
    const msg = JSON.parse(raw);
    this.sent.push(msg);
    queueMicrotask(() =>
      this.emit("message", JSON.stringify({ id: msg.id, result: { ok: true } })),
    );
  }
  close() {
    this.readyState = 3;
    this.emit("close");
  }
}

test("CDPClient dispatches virtual mouse clicks without touching OS input", async () => {
  const cdp = new CDPClient("ws://127.0.0.1:9223/devtools/page/1", {
    WebSocketImpl: FakeWS,
  });
  await cdp.connect();
  await cdp.virtualClick(120.4, 240.6);
  const methods = cdp.ws.sent.map((m) => [m.method, m.params.type, m.params.x, m.params.y]);
  assert.deepEqual(methods, [
    ["Input.dispatchMouseEvent", "mouseMoved", 120, 241],
    ["Input.dispatchMouseEvent", "mousePressed", 120, 241],
    ["Input.dispatchMouseEvent", "mouseReleased", 120, 241],
  ]);
  cdp.close();
});

test("CDPClient virtualType sends keyDown and keyUp per character", async () => {
  const cdp = new CDPClient("ws://127.0.0.1:9223/devtools/page/1", {
    WebSocketImpl: FakeWS,
  });
  await cdp.connect();
  await cdp.virtualType("hi");
  assert.equal(cdp.ws.sent.length, 4);
  assert.equal(cdp.ws.sent[0].params.text, "h");
  assert.equal(cdp.ws.sent[2].params.text, "i");
  cdp.close();
});

test("BrowserAgent.ensureRunning detects an already running CDP port", async () => {
  let spawned = false;
  const agent = new BrowserAgent({
    fetchImpl: async () => ({
      ok: true,
      json: async () => [{ type: "page", webSocketDebuggerUrl: "ws://test" }],
    }),
    spawnImpl: () => {
      spawned = true;
      return { unref() {} };
    },
  });
  const ok = await agent.ensureRunning();
  assert.equal(ok, true);
  assert.equal(spawned, false);
});
