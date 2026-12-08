/** Strategy backtester demo: seeded price path, crossover strategy, metrics and an equity chart. */
import { crossoverBacktest, performanceMetrics, simulateGbm, TRADING_DAYS } from "../lib/finance.js";
import { fitCanvas, onResize, reducedMotion, watchVisibility } from "../ui.js";

const SERIES = [
  { key: "strategyEquity", name: "Strategy", color: "#3ddc97" },
  { key: "buyHoldEquity", name: "Buy-and-hold", color: "#5aa9ff" },
];
const PAD = { top: 14, right: 104, bottom: 26, left: 44 };

const percent = (x) => `${(x * 100).toFixed(1)}%`;
const signed = (x) => (x >= 0 ? "pos" : "neg");

function stat(label, value, tone = "") {
  return `<div class="stat"><span class="label">${label}</span><span class="value ${tone}">${value}</span></div>`;
}

export function initBacktester() {
  const form = document.getElementById("backtest-form");
  const canvas = document.getElementById("backtest-chart");
  const statsBox = document.getElementById("backtest-stats");
  const errorBox = document.getElementById("backtest-error");
  const tooltip = document.getElementById("tooltip");
  let result = null;
  let progress = 1;
  let hover = null;
  let animation = 0;

  function read() {
    const v = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, Number(x)]));
    if (Object.values(v).some((x) => !Number.isFinite(x))) throw new RangeError("Please fill in every field with a number.");
    if (!(v.fast >= 2 && v.slow > v.fast)) throw new RangeError("The slow average must be longer than the fast one.");
    if (!(v.volatility > 0)) throw new RangeError("Volatility must be above zero.");
    if (v.cost < 0) throw new RangeError("Cost per trade cannot be negative.");
    return v;
  }

  function run({ animate = true } = {}) {
    let inputs;
    try {
      inputs = read();
      errorBox.textContent = "";
    } catch (error) {
      errorBox.textContent = error.message;
      return;
    }
    const prices = simulateGbm({ seed: inputs.seed, days: 3 * TRADING_DAYS, drift: inputs.drift / 100, volatility: inputs.volatility / 100 });
    result = crossoverBacktest(prices, inputs.fast, inputs.slow, inputs.cost);
    const strategy = performanceMetrics(result.strategyReturns);
    const hold = performanceMetrics(result.buyHoldReturns);

    statsBox.innerHTML =
      stat("Strategy return", percent(strategy.totalReturn), signed(strategy.totalReturn)) +
      stat("Buy-and-hold return", percent(hold.totalReturn), signed(hold.totalReturn)) +
      stat("Sharpe ratio <small>strategy / hold</small>", `${strategy.sharpe.toFixed(2)} <small>/ ${hold.sharpe.toFixed(2)}</small>`) +
      stat("Max drawdown <small>strategy / hold</small>", `${percent(strategy.maxDrawdown)} <small>/ ${percent(hold.maxDrawdown)}</small>`, "neg") +
      stat("Strategy CAGR", percent(strategy.cagr), signed(strategy.cagr)) +
      stat("Trades", String(result.trades));

    cancelAnimationFrame(animation);
    if (!animate || reducedMotion) {
      progress = 1;
      draw();
      return;
    }
    const started = performance.now();
    const step = (now) => {
      progress = 1 - (1 - Math.min(1, (now - started) / 900)) ** 3;
      draw();
      if (progress < 1) animation = requestAnimationFrame(step);
    };
    animation = requestAnimationFrame(step);
  }

  function draw() {
    if (!result || canvas.offsetParent === null) return;
    const { context: ctx, width, height } = fitCanvas(canvas);
    const n = result.strategyEquity.length;
    const all = SERIES.flatMap((s) => result[s.key]);
    let min = Math.min(...all);
    let max = Math.max(...all);
    const pad = (max - min) * 0.08 || 1;
    min -= pad;
    max += pad;
    const x = (i) => PAD.left + (i / (n - 1)) * (width - PAD.left - PAD.right);
    const y = (v) => PAD.top + (1 - (v - min) / (max - min)) * (height - PAD.top - PAD.bottom);

    ctx.clearRect(0, 0, width, height);
    ctx.font = "12px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    for (let k = 0; k <= 4; k++) {
      const value = max - (k / 4) * (max - min);
      ctx.strokeStyle = "rgba(148,163,191,.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD.left, y(value));
      ctx.lineTo(width - PAD.right, y(value));
      ctx.stroke();
      ctx.fillStyle = "#94a3bf";
      ctx.textAlign = "right";
      ctx.fillText(value.toFixed(0), PAD.left - 8, y(value));
    }
    ctx.textAlign = "center";
    for (let year = 0; year <= 3; year++) ctx.fillText(`Year ${year}`, x(Math.min(n - 1, year * TRADING_DAYS)), height - 10);

    const last = Math.max(1, Math.round(progress * (n - 1)));
    const ends = [];
    SERIES.forEach((s, index) => {
      const data = result[s.key];
      ctx.beginPath();
      for (let i = 0; i <= last; i++) ctx.lineTo(x(i), y(data[i]));
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();
      if (index === 0) {
        ctx.lineTo(x(last), height - PAD.bottom);
        ctx.lineTo(x(0), height - PAD.bottom);
        const fill = ctx.createLinearGradient(0, PAD.top, 0, height);
        fill.addColorStop(0, "rgba(61,220,151,.18)");
        fill.addColorStop(1, "rgba(61,220,151,0)");
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ends.push({ s, value: data[last], top: y(data[last]) });
    });

    // Direct labels at the line ends, nudged apart if they would overlap.
    ends.sort((a, b) => a.top - b.top);
    if (ends[1].top - ends[0].top < 32) {
      const mid = (ends[0].top + ends[1].top) / 2;
      ends[0].top = mid - 16;
      ends[1].top = mid + 16;
    }
    ctx.textAlign = "left";
    for (const end of ends) {
      ctx.fillStyle = end.s.color;
      ctx.fillRect(x(last) + 6, end.top - 1, 8, 2);
      ctx.fillStyle = "#e8eef8";
      ctx.fillText(end.s.name, x(last) + 18, end.top - 7);
      ctx.fillStyle = "#94a3bf";
      ctx.fillText(end.value.toFixed(1), x(last) + 18, end.top + 8);
    }

    if (hover !== null && progress === 1) {
      ctx.strokeStyle = "rgba(232,238,248,.4)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x(hover), PAD.top);
      ctx.lineTo(x(hover), height - PAD.bottom);
      ctx.stroke();
      for (const s of SERIES) {
        ctx.beginPath();
        ctx.arc(x(hover), y(result[s.key][hover]), 4.5, 0, 2 * Math.PI);
        ctx.fillStyle = s.color;
        ctx.strokeStyle = "#070b14";
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
      }
    }
    canvas.dataset.left = String(PAD.left);
    canvas.dataset.right = String(width - PAD.right);
  }

  canvas.addEventListener("pointermove", (event) => {
    if (!result) return;
    const box = canvas.getBoundingClientRect();
    const left = Number(canvas.dataset.left);
    const right = Number(canvas.dataset.right);
    const n = result.strategyEquity.length;
    const t = Math.min(1, Math.max(0, (event.clientX - box.left - left) / (right - left)));
    hover = Math.round(t * (n - 1));
    draw();
    tooltip.textContent = `Day ${hover}: strategy ${result.strategyEquity[hover].toFixed(1)}, buy-and-hold ${result.buyHoldEquity[hover].toFixed(1)}`;
    tooltip.hidden = false;
    const tip = tooltip.getBoundingClientRect();
    tooltip.style.left = `${Math.min(window.innerWidth - tip.width - 8, Math.max(8, event.clientX - tip.width / 2))}px`;
    tooltip.style.top = `${Math.max(8, box.top - tip.height - 8)}px`;
  });
  canvas.addEventListener("pointerleave", () => {
    hover = null;
    tooltip.hidden = true;
    draw();
  });

  form.addEventListener("input", () => run({ animate: false }));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run();
  });
  document.getElementById("new-seed").addEventListener("click", () => {
    form.elements.seed.value = String(Math.floor(Math.random() * 100000));
    run();
  });
  onResize(draw);

  run({ animate: false });
  let played = false;
  watchVisibility(canvas, (visible) => {
    if (visible && !played) {
      played = true;
      run();
    }
  }, 0.3);
}
