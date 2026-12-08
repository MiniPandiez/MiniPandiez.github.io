import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blackScholes, crossoverBacktest, impliedVolatility, mulberry32, normCdf,
  performanceMetrics, simulateGbm, sma,
} from "../assets/js/lib/finance.js";

const close = (actual, expected, tol, message) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${message ?? ""} expected ${expected}, got ${actual}`);

test("random numbers are reproducible and in [0, 1)", () => {
  const a = mulberry32(7);
  const b = mulberry32(7);
  for (let i = 0; i < 1000; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test("normal CDF matches known values", () => {
  close(normCdf(0), 0.5, 1e-7);
  close(normCdf(1.96), 0.9750021, 1e-6);
  close(normCdf(-1), 0.1586553, 1e-6);
});

test("GBM paths are seeded and have the expected log drift", () => {
  const options = { seed: 1, days: 252, drift: 0.08, volatility: 0.2 };
  assert.deepEqual(simulateGbm(options), simulateGbm(options));
  assert.notDeepEqual(simulateGbm(options), simulateGbm({ ...options, seed: 2 }));

  // Mean of log(S_T / S_0) over many paths is (mu - sigma^2 / 2) T; allow 4 standard errors.
  const paths = 2000;
  let sum = 0;
  for (let seed = 0; seed < paths; seed++) {
    const p = simulateGbm({ ...options, seed });
    sum += Math.log(p[p.length - 1] / p[0]);
  }
  close(sum / paths, 0.08 - 0.02, (4 * 0.2) / Math.sqrt(paths));
});

test("SMA is NaN until the window fills", () => {
  const out = sma([1, 2, 3, 4], 2);
  assert.ok(Number.isNaN(out[0]));
  assert.deepEqual(out.slice(1), [1.5, 2.5, 3.5]);
});

test("backtest uses only past prices (no look-ahead)", () => {
  const prices = simulateGbm({ seed: 3, days: 300, drift: 0.05, volatility: 0.3 });
  const base = crossoverBacktest(prices, 5, 20);
  const changed = [...prices];
  changed[200] *= 1.5; // a shock on day 200 cannot change positions up to day 200
  const shocked = crossoverBacktest(changed, 5, 20);
  assert.deepEqual(shocked.positions.slice(0, 201), base.positions.slice(0, 201));
});

test("buy-and-hold equity ends at the price ratio and costs only reduce returns", () => {
  const prices = simulateGbm({ seed: 4, days: 500, drift: 0.1, volatility: 0.25 });
  const free = crossoverBacktest(prices, 10, 30, 0);
  const costly = crossoverBacktest(prices, 10, 30, 25);
  close(free.buyHoldEquity.at(-1), (100 * prices.at(-1)) / prices[0], 1e-9);
  assert.ok(free.trades > 0);
  assert.ok(costly.strategyEquity.at(-1) < free.strategyEquity.at(-1));
});

test("backtest rejects invalid windows and costs", () => {
  const prices = simulateGbm({ seed: 5, days: 100, drift: 0, volatility: 0.2 });
  assert.throws(() => crossoverBacktest(prices, 20, 10), RangeError);
  assert.throws(() => crossoverBacktest(prices, 5, 200), RangeError);
  assert.throws(() => crossoverBacktest(prices, 5, 20, -1), RangeError);
});

test("performance metrics on a known series", () => {
  const m = performanceMetrics([0.1, -0.5, 0.2]);
  close(m.totalReturn, 1.1 * 0.5 * 1.2 - 1, 1e-12);
  close(m.maxDrawdown, -0.5, 1e-12);
  assert.equal(performanceMetrics([0.01, 0.01]).sharpe, 0); // zero volatility
});

test("Black-Scholes matches the textbook example (Hull)", () => {
  const call = blackScholes({ spot: 42, strike: 40, maturity: 0.5, rate: 0.1, vol: 0.2, type: "call" });
  const put = blackScholes({ spot: 42, strike: 40, maturity: 0.5, rate: 0.1, vol: 0.2, type: "put" });
  close(call.price, 4.76, 0.005);
  close(put.price, 0.81, 0.005);
});

test("put-call parity and Greeks agree with finite differences", () => {
  const base = { spot: 100, strike: 95, maturity: 0.75, rate: 0.03, vol: 0.3 };
  const call = blackScholes({ ...base, type: "call" });
  const put = blackScholes({ ...base, type: "put" });
  close(call.price - put.price, base.spot - base.strike * Math.exp(-base.rate * base.maturity), 1e-6);

  const h = 1e-3;
  const at = (change) => blackScholes({ ...base, ...change, type: "call" }).price;
  close(call.delta, (at({ spot: 100 + h }) - at({ spot: 100 - h })) / (2 * h), 1e-4, "delta");
  close(call.gamma, (at({ spot: 100 + h }) - 2 * call.price + at({ spot: 100 - h })) / h ** 2, 1e-3, "gamma");
  close(call.vega, (at({ vol: 0.3 + h }) - at({ vol: 0.3 - h })) / (2 * h), 1e-3, "vega");
  close(call.rho, (at({ rate: 0.03 + h }) - at({ rate: 0.03 - h })) / (2 * h), 1e-3, "rho");
  close(call.theta, -(at({ maturity: 0.75 + h }) - at({ maturity: 0.75 - h })) / (2 * h), 1e-3, "theta");
});

test("implied volatility recovers the volatility used to price", () => {
  for (const type of ["call", "put"]) {
    const option = { spot: 100, strike: 110, maturity: 1, rate: 0.02, type };
    const price = blackScholes({ ...option, vol: 0.37 }).price;
    close(impliedVolatility({ ...option, price }), 0.37, 1e-6);
  }
  assert.throws(() => impliedVolatility({ price: 1000, spot: 100, strike: 100, maturity: 1, rate: 0 }), RangeError);
});

test("option inputs are validated", () => {
  assert.throws(() => blackScholes({ spot: -1, strike: 100, maturity: 1, rate: 0, vol: 0.2 }), RangeError);
  assert.throws(() => blackScholes({ spot: 100, strike: 100, maturity: 1, rate: 0, vol: 0.2, type: "swap" }), RangeError);
});
