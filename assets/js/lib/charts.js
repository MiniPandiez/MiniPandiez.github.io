/**
 * Small, dependency-free SVG charts. Each function returns an SVG string so it
 * can be unit tested without a browser. Colours come from CSS classes in
 * site.css; every mark carries a `data-tip` that the page shows on hover/focus.
 */

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape text for use inside SVG/HTML markup or attributes. */
export const escapeXml = (value) => String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

/** "Nice" axis ticks from at or below min to at or above max. */
export function niceTicks(min, max, target = 4) {
  if (!(max > min)) return [min];
  const raw = (max - min) / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw);
  const ticks = [];
  const end = Math.ceil(max / step - 1e-9) * step;
  for (let v = Math.floor(min / step + 1e-9) * step; v <= end + step * 1e-9; v += step) {
    ticks.push(Number(v.toFixed(10)));
  }
  return ticks;
}

/** A bar path with 4px rounded corners at the data end only. */
function barPath(x, y, width, height, radius = 4) {
  const r = Math.min(radius, width / 2, height);
  return (
    `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}` +
    `H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`
  );
}

const round = (v) => Math.round(v * 10) / 10;

/**
 * Single-series column chart (a zero baseline is always included).
 * @param {{labels: string[], values: number[], title: string, format?: (v:number)=>string,
 *          tickEvery?: number, annotate?: number[], width?: number}} options
 *   width: drawing width in CSS pixels (charts are redrawn on resize, so text stays 12px).
 *   annotate: indexes whose values are labelled directly above the bar.
 */
export function columnChart({ labels, values, title, format = String, tickEvery = 1, annotate = [], width = 640 }) {
  if (labels.length !== values.length || values.length === 0) throw new RangeError("labels and values must match");
  const height = 260;
  const m = { top: 24, right: 8, bottom: 30, left: 40 };
  const plotW = width - m.left - m.right;
  const plotH = height - m.top - m.bottom;
  const ticks = niceTicks(0, Math.max(...values));
  const top = ticks[ticks.length - 1];
  const yOf = (v) => m.top + plotH - (v / top) * plotH;
  const slot = plotW / values.length;
  const barW = Math.max(1, slot - 2); // 2px surface gap between bars

  const grid = ticks
    .map((t) => `<line class="chart-grid" x1="${m.left}" x2="${width - m.right}" y1="${round(yOf(t))}" y2="${round(yOf(t))}"/>` +
      `<text class="chart-axis" x="${m.left - 6}" y="${round(yOf(t)) + 4}" text-anchor="end">${escapeXml(format(t))}</text>`)
    .join("");

  const bars = values
    .map((v, i) => {
      const x = m.left + i * slot + 1;
      const y = yOf(v);
      const tip = `${labels[i]}: ${format(v)}`;
      return `<path class="chart-bar" d="${barPath(round(x), round(y), round(barW), round(m.top + plotH - y))}" ` +
        `data-tip="${escapeXml(tip)}" tabindex="0" aria-label="${escapeXml(tip)}"/>`;
    })
    .join("");

  const xLabels = labels
    .map((label, i) => (i % tickEvery === 0
      ? `<text class="chart-axis" x="${round(m.left + (i + 0.5) * slot)}" y="${height - 10}" text-anchor="middle">${escapeXml(label)}</text>`
      : ""))
    .join("");

  const notes = annotate
    .map((i) => `<text class="chart-label" x="${round(m.left + (i + 0.5) * slot)}" y="${round(yOf(values[i])) - 6}" text-anchor="middle">${escapeXml(format(values[i]))}</text>`)
    .join("");

  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">` +
    `<title>${escapeXml(title)}</title>${grid}${bars}` +
    `<line class="chart-baseline" x1="${m.left}" x2="${width - m.right}" y1="${m.top + plotH}" y2="${m.top + plotH}"/>` +
    `${xLabels}${notes}</svg>`;
}

/**
 * Horizontal interval chart (forest plot) with a reference line at zero.
 * @param {{rows: {label: string, estimate: number, low: number, high: number}[], title: string,
 *          format?: (v:number)=>string, width?: number}} options
 *   Below 520px wide, row labels move above their intervals.
 */
export function intervalChart({ rows, title, format = String, width = 640 }) {
  if (rows.length === 0) throw new RangeError("rows must not be empty");
  const stacked = width < 520;
  const rowH = stacked ? 58 : 46;
  const m = { top: 12, right: 24, bottom: 34, left: stacked ? 24 : 230 };
  const height = m.top + rows.length * rowH + m.bottom;
  const extent = Math.max(...rows.flatMap((r) => [Math.abs(r.low), Math.abs(r.high)]));
  const limit = extent * 1.15;
  const ticks = niceTicks(-extent, extent, stacked ? 3 : 6).filter((t) => Math.abs(t) <= limit);
  const lo = -limit;
  const hi = limit;
  const xOf = (v) => m.left + ((v - lo) / (hi - lo)) * (width - m.left - m.right);
  const bottom = m.top + rows.length * rowH;

  const axis = ticks
    .map((t) => `<line class="${t === 0 ? "chart-zero" : "chart-grid"}" x1="${round(xOf(t))}" x2="${round(xOf(t))}" y1="${m.top}" y2="${bottom}"/>` +
      `<text class="chart-axis" x="${round(xOf(t))}" y="${bottom + 20}" text-anchor="middle">${escapeXml(format(t))}</text>`)
    .join("");

  const marks = rows
    .map((row, i) => {
      const y = m.top + (i + 0.5) * rowH + (stacked ? 10 : 0);
      const tip = `${row.label}: ${format(row.estimate)} (95% CI ${format(row.low)} to ${format(row.high)})`;
      const label = stacked
        ? `<text class="chart-row" x="${m.left}" y="${y - 16}">${escapeXml(row.label)}</text>`
        : `<text class="chart-row" x="${m.left - 14}" y="${y + 4}" text-anchor="end">${escapeXml(row.label)}</text>`;
      return label +
        `<g class="chart-interval" data-tip="${escapeXml(tip)}" tabindex="0" aria-label="${escapeXml(tip)}">` +
        `<rect class="chart-hit" x="${round(xOf(row.low)) - 6}" y="${y - 14}" width="${round(xOf(row.high) - xOf(row.low)) + 12}" height="28"/>` +
        `<line x1="${round(xOf(row.low))}" x2="${round(xOf(row.high))}" y1="${y}" y2="${y}"/>` +
        `<line x1="${round(xOf(row.low))}" x2="${round(xOf(row.low))}" y1="${y - 7}" y2="${y + 7}"/>` +
        `<line x1="${round(xOf(row.high))}" x2="${round(xOf(row.high))}" y1="${y - 7}" y2="${y + 7}"/>` +
        `<circle cx="${round(xOf(row.estimate))}" cy="${y}" r="5"/></g>`;
    })
    .join("");

  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">` +
    `<title>${escapeXml(title)}</title>${axis}${marks}</svg>`;
}
