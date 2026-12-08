import assert from "node:assert/strict";
import { test } from "node:test";
import { columnChart, escapeXml, intervalChart, niceTicks } from "../assets/js/lib/charts.js";

const count = (text, pattern) => (text.match(pattern) ?? []).length;

test("escapeXml escapes markup characters", () => {
  assert.equal(escapeXml(`<a href="x">&'</a>`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
});

test("niceTicks covers the range with round steps", () => {
  assert.deepEqual(niceTicks(0, 16.4), [0, 5, 10, 15, 20]);
  assert.deepEqual(niceTicks(-0.013, 0.013), [-0.02, -0.01, 0, 0.01, 0.02]);
  assert.deepEqual(niceTicks(0, 10), [0, 2.5, 5, 7.5, 10]);
});

test("columnChart draws one bar per value with a tooltip each", () => {
  const svg = columnChart({ labels: ["a", "b", "c"], values: [1, 2, 3], title: "T <x>" });
  assert.equal(count(svg, /class="chart-bar"/g), 3);
  assert.equal(count(svg, /data-tip=/g), 3);
  assert.ok(svg.includes("<title>T &lt;x&gt;</title>"));
  assert.throws(() => columnChart({ labels: ["a"], values: [1, 2], title: "" }), RangeError);
});

test("intervalChart draws a zero line and one interval per row", () => {
  const svg = intervalChart({
    rows: [{ label: "A − B", estimate: -0.001, low: -0.004, high: 0.002 }, { label: "C", estimate: 0.007, low: 0.003, high: 0.012 }],
    title: "Differences",
  });
  assert.equal(count(svg, /class="chart-interval"/g), 2);
  assert.equal(count(svg, /class="chart-zero"/g), 1);
});

test("charts draw at the requested width", () => {
  const rows = [{ label: "A", estimate: 0, low: -1, high: 1 }];
  assert.ok(intervalChart({ rows, title: "x", width: 900 }).includes('viewBox="0 0 900 '));
  assert.ok(columnChart({ labels: ["a"], values: [1], title: "x", width: 333 }).includes('viewBox="0 0 333 '));
});
