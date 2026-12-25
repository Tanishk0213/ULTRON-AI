(() => {
  const byId = (id) => document.getElementById(id);
  const canvas = byId("waves");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const waveEl = byId("wave");
  const privacyEl = byId("privacy");
  const stateEl = byId("state");
  const statusEl = byId("coreStatus");
  const clockEl = byId("clock");
  const lookBtn = byId("changeLook");
  const lookName = byId("lookName");
  const motionBtn = byId("pauseMotion");
  const playShape = byId("playShape");
  const planEl = byId("taskPlan");

  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let motionEnabled =
    localStorage.getItem("ultron.motion") === "on" ||
    (!localStorage.getItem("ultron.motion") && !reduce.matches);
  let w = 0,
    h = 0,
    frameTime = 0,
    elapsed = 0,
    liveSignal = 0;

  function syncMotion() {
    document.body.classList.toggle("still", !motionEnabled);
    if (playShape) {
      playShape.setAttribute(
        "d",
        motionEnabled ? "M6 5h4v14H6zm8 0h4v14h-4z" : "M6 4v16l14-8z",
      );
    }
    if (motionBtn) {
      const label = motionEnabled ? "Pause motion" : "Play motion";
      motionBtn.setAttribute("aria-label", label);
      motionBtn.title = label;
    }
  }

  function applyLook(look) {
    const visorMode = look !== "reactor";
    document.body.classList.toggle("sentinel", visorMode);
    if (lookName) lookName.textContent = visorMode ? "Visor" : "Reactor";
  }

  function syncState() {
    const headline = (stateEl?.textContent || "").toLowerCase();
    const privacy = (privacyEl?.textContent || "").toLowerCase();
    const isActive = waveEl?.classList.contains("active");
    const isLive = waveEl?.classList.contains("liveInput");
    const planPhase = planEl && !planEl.hidden ? planEl.dataset.phase : "";

    let state = "ready";
    let label = "Ready";

    if (privacy.includes("muted") || headline.includes("muted")) {
      state = "paused";
      label = "Muted";
    } else if (planPhase === "stopped") {
      state = "paused";
      label = "Stopped";
    } else if (headline.includes("starting")) {
      state = "working";
      label = "Starting";
    } else if (
      headline.includes("listening") ||
      privacy.includes("listening") ||
      isLive
    ) {
      state = "listening";
      label = "Listening";
    } else if (headline.includes("working") || headline.includes("testing") || isActive) {
      state = "working";
      label = "Working";
    } else if (
      privacy.includes("hey ultron") ||
      headline.includes("hey ultron") ||
      privacy.includes("hey ultron") ||
      headline.includes("hey ultron")
    ) {
      state = "review";
      label = "Standby";
    }

    document.body.dataset.state = state;
    if (statusEl) statusEl.textContent = label;

    const rawSignal = parseFloat(
      waveEl?.style.getPropertyValue("--signal") || "0",
    );
    liveSignal = Number.isFinite(rawSignal) ? Math.max(0, Math.min(1, rawSignal)) : 0;
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(elapsed);
  }

  function drawReactor(t) {
    const state = document.body.dataset.state || "ready";
    const hot = state === "working" || state === "listening";
    const pause = state === "paused";
    const gap = h * 0.54;
    const len = Math.min(w / 2 - gap - 20, h * 1.26);
    if (len < 10) return;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    const sigBoost = liveSignal > 0 ? 0.65 + liveSignal * 1.45 : 1;
    const amp = (hot ? 1.65 : pause ? 0.18 : 1) * sigBoost;

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const grad = ctx.createLinearGradient(gap, 0, gap + len, 0);
      grad.addColorStop(0, "#ff5f29");
      grad.addColorStop(0.5, "#f5441eaa");
      grad.addColorStop(1, "#ff401000");
      ctx.strokeStyle = grad;
      ctx.fillStyle = grad;

      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        for (let x = 0; x < len; x += 2) {
          const u = x / len;
          const phase = u * 17 - t * (hot ? 3.5 : 1.5) + i * 0.6;
          const y =
            amp *
            h *
            0.037 *
            (1 - u) ** 1.5 *
            Math.sin(u * 19 + t + i * 0.3) *
            Math.cos(phase + side * 0.2);
          ctx.lineTo(gap + x, y);
        }
        ctx.globalAlpha = 0.42 - i * 0.08;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      for (let x = 0; x < len; x += 4.6) {
        const u = x / len;
        const wave =
          Math.sin(12 * u - t * 1.35) * 0.53 +
          0.27 * Math.sin(26 * u - t * 1.8 + side) +
          0.15 * Math.cos(65 * u + t * 2) +
          0.05 * Math.sin(x + t);
        const y = 1 + amp * h * 0.17 * (1 - u) ** 1.5 * Math.abs(wave);
        ctx.globalAlpha = 0.39 + 0.45 * Math.abs(wave);
        ctx.fillRect(gap + x, -y, 0.95, 2 * y);
      }
      for (let j = 0; j < 54; j++) {
        const u = (j * 0.618 + t * 0.018) % 1;
        const y = (Math.sin(j * 391) * 0.36 + Math.sin(t * 0.7 + j) * 0.026) * h;
        ctx.globalAlpha = (1 - u) * (0.35 + 0.3 * Math.sin(1.5 * t + j));
        ctx.fillRect(gap + len * u, y, j % 3 === 0 ? 2 : 1, 1.5);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawVisor(t) {
    const mode = document.body.dataset.state || "ready";
    const waiting = mode === "review";
    const listening = mode === "listening";
    const active = mode === "working" || listening;
    const paused = mode === "paused" || mode === "offline";
    const rgb = paused ? "131,142,156" : waiting ? "255,181,82" : "255,62,48";
    const paint = (a) => "rgba(" + rgb + "," + a + ")";
    const R = h * 0.455;
    const cy = h * 0.443;
    const cx = w / 2;
    const tau = Math.PI * 2;
    const time = t * (active ? 1.75 : 0.58);
    const sigBoost = liveSignal > 0 ? 0.7 + liveSignal * 1.35 : 1;

    ctx.save();
    ctx.translate(cx, cy);
    const halo = ctx.createRadialGradient(0, 0, R * 0.52, 0, 0, R * 1.52);
    halo.addColorStop(0, paint(0));
    halo.addColorStop(0.32, paint(active ? 0.15 : 0.066));
    halo.addColorStop(1, paint(0));
    ctx.fillStyle = halo;
    ctx.fillRect(-w / 2, -cy, w, h);

    const path = (x, y, x1, y1, color, width = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    const segment = (r, a, delta, alpha, width) => {
      ctx.strokeStyle = paint(alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + delta);
      ctx.stroke();
    };

    for (const s of [0, Math.PI]) {
      segment(R * 0.888, s - 0.98, 1.96, 0.27, 0.9);
      segment(R * 0.963, s - 0.96, 1.92, 0.2, 1);
      for (let i = -27; i <= 27; i++) {
        const a = s + i * 0.038;
        const sn = Math.sin(a);
        const cs = Math.cos(a);
        const r = R * 0.985;
        const r2 = r + R * (i % 5 === 0 ? 0.055 : 0.023);
        const bright = 0.46 + 0.32 * Math.cos(time * 1.8 - i * 0.17);
        path(cs * r, sn * r, cs * r2, sn * r2, paint(bright), i % 5 === 0 ? 1.7 : 1);
      }
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R * 1.25, s - 1.02, s + 1.02);
      ctx.closePath();
      ctx.clip();
      for (let k = 0; k < 14; k++) {
        segment(
          R * 0.92,
          s + time * 0.26 + (k * tau) / 14,
          k % 3 === 0 ? 0.205 : 0.048,
          0.76,
          2,
        );
        segment(R * 1.075, s - time * 0.19 + (k * tau) / 14, 0.27, 0.19, 0.95);
      }
      ctx.restore();
    }

    for (let n = 0; n < 235; n++) {
      const a = n * 2.39996 + time * 0.09 * (1 + (n % 7) * 0.11);
      const rho = R * (1.05 + (n % 27) / 14);
      const x = Math.cos(a) * rho;
      const z = Math.sin(a) * rho;
      const depth = (R * 6) / (R * 6 + z);
      const y = (Math.sin(n * 103.5) * R * 0.86 + z * 0.095) * depth;
      if (Math.abs(x) * depth < R * 0.83) continue;
      const opacity = (0.22 + 0.2 * Math.sin(n + time * 1.8)) * depth;
      ctx.fillStyle = n % 6 ? paint(opacity) : "rgba(225,230,255," + opacity + ")";
      ctx.fillRect(x * depth, y, 1.2 * depth, 1.2 * depth);
    }

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const start = R * 0.81;
      const len = Math.min(w * 0.48 - start, h * 1.18);
      const y = -h * 0.111;
      if (len > 10) {
        const line = ctx.createLinearGradient(start, y, start + len, y);
        line.addColorStop(0, paint(0.88));
        line.addColorStop(0.45, paint(0.35));
        line.addColorStop(1, paint(0));
        path(start, y, start + len, y, line);
        for (let i = 0; i < len; i += 4.2) {
          const f = i / len;
          const pulse = Math.exp(-((f - 0.46) ** 2) / 0.037);
          const resonance = Math.abs(
            Math.sin(i * 0.13 - time * 3) * 0.47 +
              Math.sin(i * 0.07 + time * 2) * 0.29 +
              0.2 * Math.sin(i * 0.4 + time),
          );
          const q = paused
            ? 0
            : (listening ? 0.22 : active ? 0.15 : 0.066) *
              sigBoost *
              h *
              pulse *
              resonance;
          ctx.fillStyle = paint(0.18 + resonance * 0.58);
          ctx.fillRect(start + i, y - 1 - q, 1.1, 2 + 2 * q);
        }
        const lead = start + len * ((time * 0.28) % 1);
        ctx.shadowColor = paint(1);
        ctx.shadowBlur = 8;
        ctx.fillStyle = paint(0.8);
        ctx.fillRect(lead, y - 1, 5, 2);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function draw(t) {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    if (document.body.classList.contains("sentinel")) drawVisor(t);
    else drawReactor(t);
  }

  function render(time) {
    if (
      time - frameTime > 32 &&
      motionEnabled &&
      document.body.dataset.state !== "paused" &&
      !document.hidden
    ) {
      elapsed += Math.min(50, time - frameTime) * 0.001;
      frameTime = time;
      draw(elapsed);
    }
    requestAnimationFrame(render);
  }

  if (lookBtn) {
    lookBtn.addEventListener("click", () => {
      const next = document.body.classList.contains("sentinel")
        ? "reactor"
        : "visor";
      localStorage.setItem("ultron.look", next);
      applyLook(next);
      draw(elapsed);
    });
  }

  if (motionBtn) {
    motionBtn.addEventListener("click", () => {
      motionEnabled = !motionEnabled;
      localStorage.setItem("ultron.motion", motionEnabled ? "on" : "off");
      syncMotion();
      draw(elapsed);
    });
  }

  const updateClock = () => {
    if (clockEl) {
      clockEl.textContent = new Date().toLocaleTimeString("en-GB", {
        hour12: false,
      });
    }
  };
  updateClock();
  setInterval(updateClock, 1000);

  // Sync ULTRON theme switcher highlight with ULTRON's theme buttons if user picks Light
  const syncTheme = () => {
    const selected = document.querySelector(".theme button.selected");
    const theme = selected?.dataset.theme || "dark";
    document.body.classList.toggle("ultron-light", theme === "light");
  };
  const themeBox = document.querySelector(".theme");
  if (themeBox) {
    new MutationObserver(syncTheme).observe(themeBox, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  const stateObserver = new MutationObserver(() => {
    syncState();
    draw(elapsed);
  });
  for (const node of [waveEl, privacyEl, stateEl, planEl]) {
    if (!node) continue;
    stateObserver.observe(node, {
      attributes: true,
      childList: true,
      characterData: true,
      subtree: true,
      attributeFilter: ["class", "style", "hidden", "data-phase"],
    });
  }

  new ResizeObserver(resize).observe(canvas);
  applyLook(localStorage.getItem("ultron.look") === "reactor" ? "reactor" : "visor");
  syncMotion();
  syncState();
  syncTheme();
  resize();
  requestAnimationFrame(render);
})();
