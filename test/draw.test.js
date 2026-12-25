const test = require("node:test");
const assert = require("node:assert/strict");
const {
  SHAPES,
  parseDrawCommand,
  getStrokes,
  mapPoint,
  playStrokes,
} = require("../app/draw");

test("parseDrawCommand recognizes English and Tanglish draw requests", () => {
  assert.deepEqual(parseDrawCommand("open paint and draw cycle"), {
    shape: "cycle",
    openPaint: true,
  });
  assert.deepEqual(parseDrawCommand("draw a bicycle"), {
    shape: "cycle",
    openPaint: false,
  });
  assert.deepEqual(parseDrawCommand("paint la star varai"), {
    shape: "star",
    openPaint: true,
  });
  assert.equal(parseDrawCommand("open chrome and search youtube"), null);
});

test("all built-in multi-stroke shapes stay inside normalized [0,1] bounds", () => {
  for (const name of Object.keys(SHAPES)) {
    const strokes = getStrokes(name);
    assert.ok(strokes.length >= 1, `${name} should have strokes`);
    for (const stroke of strokes) {
      assert.ok(stroke.length >= 2, `${name} stroke should have >=2 points`);
      for (const [x, y] of stroke) {
        assert.ok(x >= 0 && x <= 1, `${name} x=${x} out of range`);
        assert.ok(y >= 0 && y <= 1, `${name} y=${y} out of range`);
      }
    }
  }
  assert.ok(getStrokes("cycle").length >= 15, "cycle should be detailed multi-stroke");
});

test("mapPoint fits points inside padded canvas rectangle", () => {
  const rect = { x: 100, y: 200, width: 1000, height: 500 };
  const p = mapPoint([0.5, 0.5], rect);
  assert.equal(p.x, 600);
  assert.equal(p.y, 450);
});

test("playStrokes always releases mouse button even when cancelled mid-stroke", async () => {
  const events = [];
  const driver = {
    move: (p) => events.push(["move", p.x, p.y]),
    down: (b) => events.push(["down", b]),
    up: (b) => events.push(["up", b]),
  };
  let calls = 0;
  await assert.rejects(
    playStrokes(
      getStrokes("star"),
      { x: 0, y: 0, width: 500, height: 500 },
      driver,
      {
        delay: async () => {},
        checkCancel: () => {
          if (++calls === 5) throw Error("Cancelled");
        },
      },
    ),
    /Cancelled/,
  );
  assert.equal(events.at(-1)[0], "up", "mouse button must always be released");
});
