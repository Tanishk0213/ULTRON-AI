const test = require("node:test");
const assert = require("node:assert/strict");
const { local, validate } = require("../app/commands");
const { indexDesktopApps, openWindowsApp } = require("../app/windows-apps");
const {
  placement,
  atPlacement,
  fittedPlacement,
  dragToEdge,
} = require("../app/window-control");
const { matchesApp } = require("../app/open-check");
const { EventEmitter } = require("node:events");

test("spoken requests resolve named and foreground snap targets", () => {
  for (const [phrase, action, text] of [
    [
      "intha window ah left side la vai",
      "snap_left",
      "active",
    ],
    ["Move the current window to the right half", "snap_right", "active"],
    ["idha valadhu pakkam vai", "snap_right", "active"],
    ["intha window va drag panni right side la podu", "snap_right", "active"],
    ["Paint ah left side la vai", "snap_left", "paint"],
    [
      "Paint window ah left side la drag panni vai",
      "snap_left",
      "paint",
    ],
    ["MS Paint ah maximize pannu", "maximize_window", "paint"],
    ["close Microsoft Paint", "close_window", "paint"],
    ["Paint ah moodu", "close_window", "paint"],
    [
      "Android Studio ah screen oda left side la vai",
      "snap_left",
      "androidstudio",
    ],
    ["Snap Command Prompt right", "snap_right", "cmd"],
    ["Android Studio open pannu", "open", "androidstudio"],
    ["open Android Studio", "open", "androidstudio"],
  ]) {
    const step = local(phrase, "auto", "win32");
    assert.deepEqual(step, { action, text }, phrase);
    if (process.platform === "win32")
      assert.deepEqual(validate([step]), [step]);
  }
  for (const phrase of [
    "don't snap Paint left",
    "Paint ah left la vai vendam",
    "left click",
    "right click",
    "Paint ah left la vai apparam Chrome thora",
    "close this",
    "close unknown.exe",
    "drag the file to the left",
  ])
    assert.doesNotMatch(
      local(phrase, "auto", "win32")?.action || "",
      /snap_|_window/,
    );
});

test(
  "only explicit app names and foreground aliases can select a window",
  { skip: process.platform !== "win32" },
  () => {
    for (const [target, text] of [
      ["current_window", "active"],
      ["paint.exe", "paint"],
      ["Android Studio", "androidstudio"],
    ]) {
      assert.deepEqual(validate([{ action: "snap_left", target }]), [
        { action: "snap_left", text },
      ]);
    }
    assert.throws(
      () =>
        validate([
          { action: "snap_left", text: "unknown.exe", target: "active" },
        ]),
      /Unsupported window target/,
    );
  },
);

test("identity checks distinguish the real Paint, an Android Studio window and a similarly named app", () => {
  assert.equal(matchesApp("paint", { id: "MSPaint.exe" }, "win32"), true);
  assert.equal(matchesApp("paint", { id: "FakePaint.exe" }, "win32"), false);
  assert.equal(
    matchesApp("androidstudio", { id: "studio64.exe" }, "win32"),
    true,
  );
  assert.equal(matchesApp("androidstudio", { id: "code.exe" }, "win32"), false);
  assert.equal(
    matchesApp(
      "cmd",
      { id: "WindowsTerminal.exe", console: "powershell" },
      "win32",
    ),
    false,
  );
});

test("installed desktop apps are matched by exact name without arbitrary arguments", () => {
  const file = "D:\\Apps\\Editor\\Edit.exe";
  const index = indexDesktopApps([
    { Name: "Text Editor", Target: file },
    { Name: "Text Editor", Target: file },
    { Name: "Notepad++", Target: file },
    { Name: "Duplicated", Target: file },
    { Name: "duplicated", Target: "D:\\Apps\\Other.exe" },
    { Name: "Unsafe", Target: file, Arguments: "--run" },
    { Name: "URI", Target: "https://not-an-app.example/a.exe" },
    { Name: "Network", Target: "\\\\server\\share\\app.exe" },
    { Name: "Installer", Target: "D:\\Apps\\setup.exe" },
    { Name: "Tool", Target: "D:\\Apps\\..\\cmd.exe" },
    { Name: "Remove Editor", Target: file },
    { Name: "Shell", Target: "C:\\Windows\\System32\\cmd.exe" },
  ]);
  assert.equal(index.get("text editor").file, file);
  assert.equal(index.get("notepad++").file, file);
  for (const key of [
    "editor",
    "duplicated",
    "unsafe",
    "uri",
    "network",
    "installer",
    "tool",
    "remove editor",
    "shell",
  ])
    assert.ok(!index.get(key), key);
});

test("Android Studio prefers a system install and uses the per-user install when needed", async () => {
  const system =
    "C:\\Program Files\\Android\\Android Studio\\bin\\studio64.exe";
  const user = "C:\\User\\Local\\Android\\android-studio\\bin\\studio64.exe";
  for (const app of [system, user]) {
    let opened;
    await openWindowsApp("androidstudio", {
      env: {
        ProgramFiles: "C:\\Program Files",
        LOCALAPPDATA: "C:\\User\\Local",
      },
      exists: (file) => file === app || file === user,
      run(file, args, options) {
        opened = file;
        assert.deepEqual(args, []);
        assert.equal(options.shell, false);
        const child = new EventEmitter();
        child.unref = () => {};
        queueMicrotask(() => child.emit("spawn"));
        return child;
      },
    });
    assert.equal(opened, app);
  }
});

test("Paint's minimum width stays inside both edges of the selected monitor", () => {
  const work = { x: -1920, y: 10, width: 1920, height: 1200 };
  const actual = { ...work, width: 1056 };
  for (const action of ["snap_left", "snap_right"]) {
    const desired = placement(action, work);
    assert.deepEqual(fittedPlacement(action, work, desired), desired);
    const fit = fittedPlacement(action, work, actual);
    assert.equal(fit.width, 1056);
    assert.equal(fit.x, action === "snap_left" ? -1920 : -1056);
    assert.equal(atPlacement({ ...fit, x: fit.x + 100 }, fit), false);
    assert.equal(atPlacement(work, fittedPlacement(action, work, work)), false);
  }
});

test("dragging only starts over a verified title bar and releases on takeover", async () => {
  const buttons = [],
    moves = [];
  const drag = {
    from: { x: 100, y: 35 },
    to: { x: 0, y: 500 },
    check() {},
    move: (p) => moves.push(p),
    button: (down) => buttons.push(down),
    canStart: () => true,
    stillActive: () => true,
    sleep: async () => {},
  };
  assert.equal(await dragToEdge({ ...drag, canStart: () => false }), false);
  assert.deepEqual(buttons, []);
  assert.equal(await dragToEdge(drag), true);
  assert.deepEqual(moves.at(-1), drag.to);
  assert.deepEqual(buttons, [true, false]);
  let checks = 0;
  await assert.rejects(
    dragToEdge({
      ...drag,
      check: () => {
        if (++checks > 4) throw Error("Cancelled");
      },
    }),
    /Cancelled/,
  );
  assert.deepEqual(buttons, [true, false, true, false]);
});
