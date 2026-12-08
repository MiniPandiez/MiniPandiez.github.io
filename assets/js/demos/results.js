/** Result charts for the late-payment study and the delay analysis. */
import { columnChart, escapeXml, intervalChart } from "../lib/charts.js";
import { lateness, transit } from "../data.js";
import { onResize } from "../ui.js";

const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(3)}`;
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const hour = (h) => `${String(h).padStart(2, "0")}:00`;

function stat(label, value) {
  return `<div class="stat"><span class="label">${label}</span><span class="value">${value}</span></div>`;
}

export function initResults() {
  // Late-payment study
  document.getElementById("ml-caption").textContent =
    `${lateness.testRows.toLocaleString("en-US")} invoices in the test period, ${(lateness.lateRate * 100).toFixed(1)}% paid late.`;
  document.getElementById("ml-table").innerHTML = lateness.models
    .map((m) => `<tr${m.chosen ? ' class="chosen"' : ""}><td>${escapeXml(m.name)}</td>` +
      `<td class="num">${m.rocAuc.toFixed(3)}</td><td class="num">${m.prAuc.toFixed(3)}</td><td class="num">${m.brier.toFixed(3)}</td></tr>`)
    .join("");
  const mlChart = document.getElementById("ml-chart");

  // Delay analysis
  const hourly = transit.hourlyAverageMinutes;
  const peak = transit.peakHours.map((h) => hourly[h]);
  const offPeak = hourly.filter((_, h) => !transit.peakHours.includes(h));
  const days = Object.values(transit.weekdayAverageMinutes); // Monday to Sunday
  const busiest = hourly.indexOf(Math.max(...hourly));
  const ttcChart = document.getElementById("ttc-chart");

  document.getElementById("ttc-stats").innerHTML =
    stat("Records analysed", transit.records.toLocaleString("en-US")) +
    stat("Rush hours <small>vs. other hours</small>", `${mean(peak).toFixed(1)} <small>vs. ${mean(offPeak).toFixed(1)} min</small>`) +
    stat("Weekdays <small>vs. weekends</small>", `${mean(days.slice(0, 5)).toFixed(1)} <small>vs. ${mean(days.slice(5)).toFixed(1)} min</small>`);
  document.getElementById("ttc-table").innerHTML = hourly
    .map((v, h) => `<tr><td>${hour(h)}</td><td class="num">${v.toFixed(2)}</td></tr>`)
    .join("");

  // Charts are drawn at their real width, so their text stays the same size on every screen.
  function draw() {
    if (mlChart.clientWidth > 0) {
      mlChart.innerHTML = intervalChart({
        rows: lateness.differences,
        title: "Differences in ROC AUC between models, with 95% bootstrap intervals",
        format: signed,
        width: mlChart.clientWidth,
      });
    }
    if (ttcChart.clientWidth > 0) {
      ttcChart.innerHTML = columnChart({
        labels: hourly.map((_, h) => hour(h)),
        values: hourly,
        title: "Average delay in minutes for each hour of the day. Delays rise to about 16 minutes from 6 to 9 am and 3 to 6 pm.",
        format: (v) => `${Number(v.toFixed(1))} min`,
        tickEvery: ttcChart.clientWidth < 520 ? 6 : 3,
        annotate: [busiest],
        width: ttcChart.clientWidth,
      });
    }
  }
  draw();
  onResize(draw);
}
