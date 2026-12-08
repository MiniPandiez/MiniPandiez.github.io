/** Options pricer demo: Black-Scholes price, Greeks and implied volatility. */
import { blackScholes, impliedVolatility } from "../lib/finance.js";

export function initPricer() {
  const form = document.getElementById("pricer-form");
  const ivForm = document.getElementById("iv-form");
  const priceOut = document.getElementById("option-price");
  const greeksBody = document.getElementById("greeks");
  const errorBox = document.getElementById("pricer-error");
  const ivOut = document.getElementById("iv-output");

  function inputs() {
    const data = new FormData(form);
    return {
      spot: Number(data.get("spot")),
      strike: Number(data.get("strike")),
      maturity: Number(data.get("maturity")),
      rate: Number(data.get("rate")) / 100,
      vol: Number(data.get("vol")) / 100,
      type: data.get("type"),
    };
  }

  function price() {
    let g;
    try {
      g = blackScholes(inputs());
      errorBox.textContent = "";
    } catch {
      errorBox.textContent = "Spot, strike, maturity and volatility must all be above zero.";
      priceOut.textContent = "—";
      greeksBody.innerHTML = "";
      return;
    }
    priceOut.textContent = `$${g.price.toFixed(4)}`;
    const rows = [
      ["Delta", g.delta, "Price change for a $1 move in the stock"],
      ["Gamma", g.gamma, "Change in delta for a $1 move"],
      ["Vega", g.vega / 100, "Price change for 1 point of volatility"],
      ["Theta", g.theta / 365, "Price change per calendar day"],
      ["Rho", g.rho / 100, "Price change for a 1% rate move"],
    ];
    greeksBody.innerHTML = rows
      .map(([name, value, meaning]) => `<tr><th scope="row">${name}<br><span class="hint">${meaning}</span></th><td class="num">${value.toFixed(4)}</td></tr>`)
      .join("");
    solveIv();
  }

  function solveIv() {
    const market = Number(new FormData(ivForm).get("market"));
    try {
      const { spot, strike, maturity, rate, type } = inputs();
      ivOut.textContent = `${(impliedVolatility({ price: market, spot, strike, maturity, rate, type }) * 100).toFixed(2)}%`;
    } catch {
      ivOut.textContent = "no volatility from 0% to 500% gives this price";
    }
  }

  form.addEventListener("input", price);
  ivForm.addEventListener("input", solveIv);
  form.addEventListener("submit", (event) => { event.preventDefault(); price(); });
  ivForm.addEventListener("submit", (event) => { event.preventDefault(); solveIv(); });
  price();
}
