# Portfolio website

[![CI](https://github.com/MiniPandiez/MiniPandiez.github.io/actions/workflows/ci.yml/badge.svg)](https://github.com/MiniPandiez/MiniPandiez.github.io/actions/workflows/ci.yml)

Source for **https://minipandiez.github.io/**, the portfolio of Taichi Imura Poolthupya.

A static site in plain HTML, CSS and JavaScript modules: no framework, no build step and no third-party scripts. The project demos run entirely in the browser.

## Live demos

| Demo | What it shows | Code |
|---|---|---|
| Strategy backtester | Seeded geometric Brownian motion prices, a moving-average crossover with transaction costs, and Sharpe ratio, drawdown and CAGR | [`finance.js`](assets/js/lib/finance.js) |
| Options pricer | Black-Scholes price, the Greeks and implied volatility by bisection | [`finance.js`](assets/js/lib/finance.js) |
| Collision simulation | A uniform-grid broad phase, compared live with brute force, and impulse-based collisions | [`collision.js`](assets/js/lib/collision.js) |
| Results charts | Bootstrap intervals from the PyTorch study and hourly delays from the transit analysis | [`charts.js`](assets/js/lib/charts.js), [`data.js`](assets/js/data.js) |

The finance and collision code are JavaScript versions of [quantitative-finance-lab](https://github.com/MiniPandiez/quantitative-finance-lab) and [Sandbox-Entity-Mechanics-Prototype](https://github.com/MiniPandiez/Sandbox-Entity-Mechanics-Prototype). The numbers in `data.js` come from [invoice-risk-scorer](https://github.com/MiniPandiez/invoice-risk-scorer) and [ttc-delay-patterns-analysis](https://github.com/MiniPandiez/ttc-delay-patterns-analysis); the file says which command produces each one.

## Structure

```text
index.html                 Page content
404.html                   Not-found page
assets/css/site.css        Styles
assets/js/boot.js          Runs before first paint
assets/js/main.js          Starts each part of the page
assets/js/ui.js            Navigation, scroll effects, filters, tabs, tooltips
assets/js/data.js          Results copied from the project repositories
assets/js/lib/             Pure, unit-tested models and chart builders
assets/js/demos/           Wires the models to the page
tests/                     Unit tests (node:test)
```

## Quality checks

- **Unit tests** for the models and charts: Black-Scholes against a textbook example, put-call parity, Greeks against finite differences, implied volatility, no look-ahead in the backtest, grid pairs equal brute-force pairs, momentum conservation, and more.
- **HTML validation** with html-validate.
- **Accessibility:** a skip link, keyboard-operable tabs, filters and charts, visible focus, a text table for every chart, and support for reduced motion and forced colours.
- **Performance:** animations pause when off screen or in a background tab.

CI runs both checks on every push.

## Run locally

```bash
python -m http.server 8000     # then open http://localhost:8000
npm test                       # unit tests (Node 20 or later)
npm run validate               # HTML validation
```

JavaScript modules do not load from `file://`, so open the site through a local server.

## License

MIT for the code. The written content is © Taichi Imura Poolthupya.
