/**
 * Results shown on the page, copied from the project repositories so the site
 * needs no build step. Re-run the commands named below to reproduce them.
 */

/**
 * invoice-risk-scorer: `python experiment.py` (synthetic data, seed 42).
 * Test period: 3,609 invoices, 32.8% paid late. The network row is the mean
 * over 5 seeds; the differences use the 5-seed average prediction and 2,000
 * bootstrap resamples.
 */
export const lateness = {
  testRows: 3609,
  lateRate: 0.328,
  models: [
    { name: "Baseline: customer's past late rate", rocAuc: 0.7769, prAuc: 0.6314, brier: 0.1732 },
    { name: "Logistic regression (kept)", rocAuc: 0.7851, prAuc: 0.6484, brier: 0.1705, chosen: true },
    { name: "Gradient boosting", rocAuc: 0.7837, prAuc: 0.6412, brier: 0.1709 },
    { name: "PyTorch network (mean of 5 seeds)", rocAuc: 0.7839, prAuc: 0.6481, brier: 0.1712 },
  ],
  differences: [
    { label: "Network − logistic regression", estimate: -0.0007, low: -0.0035, high: 0.002 },
    { label: "Network − baseline", estimate: 0.0074, low: 0.0026, high: 0.0124 },
    { label: "Logistic regression − baseline", estimate: 0.0082, low: 0.0036, high: 0.0129 },
  ],
};

/**
 * ttc-delay-patterns-analysis: `python data/generate_ttc_dataset.py --rows 120000 --seed 42`,
 * then the repository's cleaning and analysis code. Synthetic records with
 * built-in peak-hour and weekend effects, not real TTC data.
 */
export const transit = {
  records: 120000,
  hourlyAverageMinutes: [
    11.16, 10.81, 11.13, 11.05, 11.19, 10.95, 16.24, 16.38, 16.4, 16.35, 10.83, 10.98,
    11.09, 11.26, 11.05, 16.37, 16.27, 16.36, 16.24, 11.18, 11.06, 11.24, 11.04, 11.04,
  ],
  peakHours: [6, 7, 8, 9, 15, 16, 17, 18],
  weekdayAverageMinutes: { Monday: 15.27, Tuesday: 15.34, Wednesday: 15.09, Thursday: 15.24, Friday: 15.23, Saturday: 12.95, Sunday: 12.89 },
};
