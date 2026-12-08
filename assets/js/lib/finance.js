/**
 * Quantitative finance models used by the browser demos.
 *
 * A JavaScript port of the Python library in
 * https://github.com/MiniPandiez/quantitative-finance-lab, with the same
 * conventions: daily steps, 252 trading days a year and a zero risk-free rate
 * for the Sharpe ratio. Pure functions only, so they can be unit tested.
 */

export const TRADING_DAYS = 252;

/** Seeded uniform random numbers in [0, 1) (Mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal draw (Box-Muller) from a uniform generator. */
export function standardNormal(random) {
  let u = 0;
  while (u === 0) u = random();
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Simulate a price path with geometric Brownian motion.
 * @param {{seed: number, days: number, drift: number, volatility: number, start?: number}} options
 *   drift and volatility are annual, as decimals (0.08 = 8%).
 * @returns {number[]} days + 1 prices, starting at `start`.
 */
export function simulateGbm({ seed, days, drift, volatility, start = 100 }) {
  if (!(days >= 1) || !(volatility >= 0) || !(start > 0)) {
    throw new RangeError("require days >= 1, volatility >= 0 and start > 0");
  }
  const random = mulberry32(seed);
  const dt = 1 / TRADING_DAYS;
  const step = (drift - 0.5 * volatility ** 2) * dt;
  const scale = volatility * Math.sqrt(dt);
  const prices = [start];
  for (let i = 1; i <= days; i++) {
    prices.push(prices[i - 1] * Math.exp(step + scale * standardNormal(random)));
  }
  return prices;
}

/** Simple moving average; NaN until the window is full. */
export function sma(values, window) {
  if (!Number.isInteger(window) || window < 1) throw new RangeError("window must be a positive integer");
  const out = new Array(values.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    if (i >= window - 1) out[i] = sum / window;
  }
  return out;
}

const toEquity = (returns) => {
  const equity = [100];
  for (const r of returns) equity.push(equity[equity.length - 1] * (1 + r));
  return equity;
};

/**
 * Long-or-flat moving-average crossover against buy-and-hold.
 *
 * The signal at the close of day t-1 sets the position held over day t, so no
 * future information is used. Costs are charged in basis points on every
 * change of position.
 */
export function crossoverBacktest(prices, fast, slow, costBps = 0) {
  if (!(fast >= 1) || !(slow > fast)) throw new RangeError("require 1 <= fast < slow");
  if (prices.length <= slow) throw new RangeError("need more prices than the slow window");
  if (!(costBps >= 0)) throw new RangeError("costBps must be non-negative");

  const fastMa = sma(prices, fast);
  const slowMa = sma(prices, slow);
  const signal = prices.map((_, i) => (fastMa[i] > slowMa[i] ? 1 : 0)); // NaN compares false
  const positions = [0, ...signal.slice(0, -1)];

  const assetReturns = [];
  const strategyReturns = [];
  for (let t = 1; t < prices.length; t++) {
    const r = prices[t] / prices[t - 1] - 1;
    const turnover = Math.abs(positions[t] - positions[t - 1]);
    assetReturns.push(r);
    strategyReturns.push(positions[t] * r - (turnover * costBps) / 1e4);
  }

  return {
    positions,
    strategyReturns,
    buyHoldReturns: assetReturns,
    strategyEquity: toEquity(strategyReturns),
    buyHoldEquity: toEquity(assetReturns),
    trades: positions.reduce((n, p, i) => n + (i > 0 && p !== positions[i - 1] ? 1 : 0), 0),
  };
}

/** Total return, CAGR, annual volatility, Sharpe ratio and maximum drawdown. */
export function performanceMetrics(returns, periodsPerYear = TRADING_DAYS) {
  if (returns.length < 2) throw new RangeError("at least two returns are required");
  const n = returns.length;
  const mean = returns.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (n - 1));

  let equity = 1;
  let peak = 1;
  let maxDrawdown = 0;
  for (const r of returns) {
    equity *= 1 + r;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.min(maxDrawdown, equity / peak - 1);
  }
  const years = n / periodsPerYear;

  return {
    totalReturn: equity - 1,
    cagr: equity > 0 ? equity ** (1 / years) - 1 : -1,
    annualVolatility: sd * Math.sqrt(periodsPerYear),
    sharpe: sd > 0 ? (mean / sd) * Math.sqrt(periodsPerYear) : 0,
    maxDrawdown,
  };
}

/** Standard normal density. */
export const normPdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/**
 * Standard normal CDF via the complementary error function
 * (Numerical Recipes erfcc, absolute error below 1.2e-7).
 */
export function normCdf(x) {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * z);
  const erfc =
    t *
    Math.exp(
      -z * z - 1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 +
        t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? 1 - 0.5 * erfc : 0.5 * erfc;
}

function validateOption({ spot, strike, maturity, vol, type }) {
  if (!(spot > 0) || !(strike > 0)) throw new RangeError("spot and strike must be positive");
  if (!(maturity > 0)) throw new RangeError("maturity must be positive");
  if (!(vol > 0)) throw new RangeError("volatility must be positive");
  if (type !== "call" && type !== "put") throw new RangeError('type must be "call" or "put"');
}

/**
 * Black-Scholes price and Greeks for a European option (no dividends).
 * Greeks are in raw units: vega per 1.00 of volatility, theta per year,
 * rho per 1.00 of rate.
 */
export function blackScholes({ spot, strike, maturity, rate, vol, type = "call" }) {
  validateOption({ spot, strike, maturity, vol, type });
  const sqrtT = Math.sqrt(maturity);
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * vol * vol) * maturity) / (vol * sqrtT);
  const d2 = d1 - vol * sqrtT;
  const discount = Math.exp(-rate * maturity);
  const decay = -(spot * normPdf(d1) * vol) / (2 * sqrtT);

  const call = type === "call";
  const price = call
    ? spot * normCdf(d1) - strike * discount * normCdf(d2)
    : strike * discount * normCdf(-d2) - spot * normCdf(-d1);

  return {
    price,
    delta: call ? normCdf(d1) : normCdf(d1) - 1,
    gamma: normPdf(d1) / (spot * vol * sqrtT),
    vega: spot * normPdf(d1) * sqrtT,
    theta: call
      ? decay - rate * strike * discount * normCdf(d2)
      : decay + rate * strike * discount * normCdf(-d2),
    rho: call ? strike * maturity * discount * normCdf(d2) : -strike * maturity * discount * normCdf(-d2),
  };
}

/**
 * Volatility that reproduces an observed option price, by bisection.
 * Prices increase strictly with volatility, so bisection always converges
 * when the price is attainable with 0% to 500% volatility.
 */
export function impliedVolatility({ price, spot, strike, maturity, rate, type = "call" }, tol = 1e-10) {
  const at = (vol) => blackScholes({ spot, strike, maturity, rate, vol, type }).price;
  let low = 1e-6;
  let high = 5;
  if (!(price >= at(low) && price <= at(high))) {
    throw new RangeError("price is outside the range attainable with 0% to 500% volatility");
  }
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (low + high);
    const value = at(mid);
    if (Math.abs(value - price) < tol) return mid;
    if (value < price) low = mid;
    else high = mid;
  }
  return 0.5 * (low + high);
}
