/** Live collision simulation comparing the grid broad phase with brute force. */
import { bruteForcePairs, World } from "../lib/collision.js";
import { fitCanvas, onResize, reducedMotion, watchVisibility } from "../ui.js";

const WORLD = { width: 960, height: 540 };
const DT = 1 / 60;
const BRUTE_EVERY = 20; // time brute force on every 20th frame; it is the slow one
const smooth = (previous, value) => (previous === null ? value : previous * 0.9 + value * 0.1);

export function initCollisionDemo() {
  const canvas = document.getElementById("sim-canvas");
  const slider = document.getElementById("sim-count");
  const countOut = document.getElementById("sim-count-out");
  const gridBox = document.getElementById("sim-grid");
  const toggle = document.getElementById("sim-toggle");
  const statsBox = document.getElementById("sim-stats");

  let world;
  let seed = 12648430;
  let view = null;
  let frame = 0;
  let visible = false;
  let paused = reducedMotion; // with reduced motion, wait for the visitor to press Play
  let running = false;
  let last = { pairs: new Int32Array(0), checks: 0 };
  let gridMs = null;
  let bruteMs = null;

  function reset() {
    world = new World({ ...WORLD, count: Number(slider.value), seed });
    countOut.textContent = slider.value;
    frame = 0;
    gridMs = null;
    bruteMs = null;
    last = world.step(0);
    draw();
    report();
  }

  function setPaused(value) {
    paused = value;
    toggle.textContent = paused ? "Play" : "Pause";
    toggle.setAttribute("aria-pressed", String(paused));
    loop();
  }

  function loop() {
    if (running || paused || !visible) return;
    running = true;
    const tick = () => {
      if (paused || !visible || document.hidden) {
        running = false;
        return;
      }
      const t0 = performance.now();
      last = world.step(DT);
      gridMs = smooth(gridMs, performance.now() - t0);
      if (frame % BRUTE_EVERY === 0) {
        const t1 = performance.now();
        bruteForcePairs(world);
        bruteMs = smooth(bruteMs, performance.now() - t1);
      }
      frame++;
      draw();
      if (frame % 10 === 0) report();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function draw() {
    if (canvas.offsetParent === null) return;
    if (!view || canvas.width !== Math.round(view.width * Math.min(2, devicePixelRatio || 1))) view = fitCanvas(canvas);
    const { context: ctx, width, height } = view;
    const scale = Math.min(width / WORLD.width, height / WORLD.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const ratio = canvas.width / width;
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);

    if (gridBox.checked) {
      const cell = 2 * world.maxRadius;
      ctx.strokeStyle = "rgba(90,169,255,.12)";
      ctx.lineWidth = 1 / scale;
      ctx.beginPath();
      for (let x = cell; x < WORLD.width; x += cell) { ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.height); }
      for (let y = cell; y < WORLD.height; y += cell) { ctx.moveTo(0, y); ctx.lineTo(WORLD.width, y); }
      ctx.stroke();
    }

    const touching = new Uint8Array(world.count);
    for (const i of last.pairs) touching[i] = 1;
    for (const hit of [0, 1]) {
      ctx.fillStyle = hit ? "#ffc857" : "rgba(61,220,151,.85)";
      ctx.beginPath();
      for (let i = 0; i < world.count; i++) {
        if (touching[i] !== hit) continue;
        ctx.moveTo(world.x[i] + world.r[i], world.y[i]);
        ctx.arc(world.x[i], world.y[i], world.r[i], 0, 2 * Math.PI);
      }
      ctx.fill();
    }
  }

  function report() {
    const n = world.count;
    const brute = (n * (n - 1)) / 2;
    const fewer = last.checks > 0 ? brute / last.checks : 0;
    const ms = (v) => (v === null ? "…" : `${v.toFixed(2)} ms`);
    statsBox.innerHTML = [
      ["Pair checks, brute force", brute.toLocaleString("en-US")],
      ["Pair checks, grid", last.checks.toLocaleString("en-US")],
      ["Fewer checks", `${fewer.toFixed(0)}x`],
      ["Contacts this frame <small>(yellow)</small>", (last.pairs.length / 2).toLocaleString("en-US")],
      ["Grid step <small>incl. physics</small>", ms(gridMs)],
      ["Brute-force search", ms(bruteMs)],
    ].map(([label, value]) => `<div class="stat"><span class="label">${label}</span><span class="value">${value}</span></div>`).join("");
  }

  slider.addEventListener("input", reset);
  gridBox.addEventListener("change", draw);
  toggle.addEventListener("click", () => setPaused(!paused));
  document.getElementById("sim-reset").addEventListener("click", () => {
    seed = Math.floor(Math.random() * 2 ** 31);
    reset();
  });
  document.addEventListener("visibilitychange", loop);
  onResize(() => { view = null; draw(); });
  watchVisibility(canvas, (isVisible) => {
    visible = isVisible;
    if (visible) { view = null; draw(); }
    loop();
  });

  if (paused) setPaused(true);
  reset();
}
