// Deterministic multi-stroke curved drawing engine for MS Paint.
// All shapes are generated in normalized [0..1, 0..1] canvas space and mapped
// safely inside the target canvas rectangle when executed.

function circle(cx, cy, r, steps = 36, start = 0, end = Math.PI * 2) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = start + ((end - start) * i) / steps;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

const line = (x1, y1, x2, y2) => [
  [x1, y1],
  [x2, y2],
];

const SHAPES = {
  cycle() {
    const wy = 0.66;
    const lx = 0.27;
    const rx = 0.73;
    const r = 0.16;
    const bb = [0.47, 0.66]; // bottom bracket (pedal hub)
    const seatTop = [0.42, 0.42];
    const headTop = [0.65, 0.40];
    const headBot = [0.68, 0.48];
    return [
      // Rear and front wheels
      circle(lx, wy, r, 36),
      circle(rx, wy, r, 36),
      // Wheel hubs
      circle(lx, wy, 0.025, 12),
      circle(rx, wy, 0.025, 12),
      // Spokes (4 per wheel for clean, crisp look)
      line(lx - r, wy, lx + r, wy),
      line(lx, wy - r, lx, wy + r),
      line(rx - r, wy, rx + r, wy),
      line(rx, wy - r, rx, wy + r),
      // Frame diamond & stays
      line(lx, wy, bb[0], bb[1]), // chain stay
      line(lx, wy, seatTop[0], seatTop[1]), // seat stay
      line(bb[0], bb[1], seatTop[0], seatTop[1]), // seat tube
      line(bb[0], bb[1], headBot[0], headBot[1]), // down tube
      line(seatTop[0], seatTop[1], headTop[0], headTop[1]), // top tube
      // Fork to front wheel
      line(headTop[0], headTop[1], rx, wy),
      // Saddle
      line(seatTop[0], seatTop[1], seatTop[0] - 0.01, seatTop[1] - 0.06),
      [
        [seatTop[0] - 0.08, seatTop[1] - 0.06],
        [seatTop[0] + 0.05, seatTop[1] - 0.06],
      ],
      // Handlebar stem & curved bar
      line(headTop[0], headTop[1], headTop[0] - 0.02, headTop[1] - 0.09),
      [
        [headTop[0] - 0.08, headTop[1] - 0.09],
        [headTop[0] + 0.05, headTop[1] - 0.09],
        [headTop[0] + 0.08, headTop[1] - 0.06],
      ],
      // Pedal crank
      line(bb[0], bb[1], bb[0] + 0.04, bb[1] + 0.07),
      line(bb[0] + 0.01, bb[1] + 0.07, bb[0] + 0.07, bb[1] + 0.07),
    ];
  },

  house() {
    return [
      // Main wall rectangle
      [
        [0.28, 0.45],
        [0.72, 0.45],
        [0.72, 0.82],
        [0.28, 0.82],
        [0.28, 0.45],
      ],
      // Roof
      [
        [0.22, 0.46],
        [0.5, 0.2],
        [0.78, 0.46],
      ],
      // Door
      [
        [0.45, 0.82],
        [0.45, 0.62],
        [0.55, 0.62],
        [0.55, 0.82],
      ],
      // Left window
      [
        [0.33, 0.54],
        [0.41, 0.54],
        [0.41, 0.63],
        [0.33, 0.63],
        [0.33, 0.54],
      ],
      // Right window
      [
        [0.59, 0.54],
        [0.67, 0.54],
        [0.67, 0.63],
        [0.59, 0.63],
        [0.59, 0.54],
      ],
      // Chimney
      [
        [0.62, 0.31],
        [0.62, 0.2],
        [0.68, 0.2],
        [0.68, 0.37],
      ],
    ];
  },

  star() {
    const cx = 0.5;
    const cy = 0.52;
    const outer = 0.3;
    const inner = 0.12;
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? outer : inner;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return [pts];
  },

  heart() {
    const pts = [];
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = (Math.PI * 2 * i) / steps;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y =
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t);
      pts.push([0.5 + x * 0.017, 0.48 - y * 0.017]);
    }
    return [pts];
  },

  circle() {
    return [circle(0.5, 0.5, 0.28, 48)];
  },

  square() {
    return [
      [
        [0.3, 0.3],
        [0.7, 0.3],
        [0.7, 0.7],
        [0.3, 0.7],
        [0.3, 0.3],
      ],
    ];
  },

  smiley() {
    return [
      circle(0.5, 0.5, 0.28, 42),
      circle(0.4, 0.42, 0.03, 12),
      circle(0.6, 0.42, 0.03, 12),
      circle(0.5, 0.52, 0.16, 24, Math.PI * 0.18, Math.PI * 0.82),
    ];
  },
};

const ALIASES = {
  cycle: "cycle",
  bicycle: "cycle",
  bike: "cycle",
  house: "house",
  home: "house",
  star: "star",
  heart: "heart",
  circle: "circle",
  round: "circle",
  square: "square",
  box: "square",
  smiley: "smiley",
  smile: "smiley",
  face: "smiley",
};

function parseDrawCommand(text) {
  if (typeof text !== "string") return null;
  const s = text.trim().toLowerCase();
  if (!/(?:\bdraw\b|\bvarai\b|\bsketch\b|\bpaint\b)/i.test(s)) return null;
  for (const [word, shape] of Object.entries(ALIASES)) {
    if (new RegExp("\\b" + word + "\\b", "i").test(s)) {
      return { shape, openPaint: /\bpaint\b/i.test(s) };
    }
  }
  return null;
}

function getStrokes(shape) {
  const fn = SHAPES[shape];
  if (!fn) throw Error("Unsupported drawing shape: " + shape);
  return fn();
}

function mapPoint([nx, ny], rect) {
  const padX = rect.width * 0.12;
  const padY = rect.height * 0.12;
  return {
    x: Math.round(rect.x + padX + nx * (rect.width - padX * 2)),
    y: Math.round(rect.y + padY + ny * (rect.height - padY * 2)),
  };
}

// Smoothly replays multi-stroke paths using move/down/up on the driver.
// Guarantees mouse button release even if cancelled or an error is thrown.
async function playStrokes(
  strokes,
  rect,
  driver,
  {
    delay = (ms) => new Promise((ok) => setTimeout(ok, ms)),
    checkCancel = () => {},
    stepMs = 12,
    strokeGapMs = 45,
  } = {},
) {
  if (!Array.isArray(strokes) || !strokes.length) return 0;
  let completed = 0;
  for (const stroke of strokes) {
    if (!stroke || stroke.length < 2) continue;
    checkCancel();
    const start = mapPoint(stroke[0], rect);
    driver.move(start);
    await delay(stepMs);
    checkCancel();
    driver.down("left");
    try {
      for (let i = 1; i < stroke.length; i++) {
        checkCancel();
        driver.move(mapPoint(stroke[i], rect));
        await delay(stepMs);
      }
      completed++;
    } finally {
      driver.up("left");
    }
    await delay(strokeGapMs);
  }
  return completed;
}

module.exports = {
  SHAPES,
  parseDrawCommand,
  getStrokes,
  mapPoint,
  playStrokes,
};
