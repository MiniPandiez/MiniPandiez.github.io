/**
 * 2D circle collisions with a uniform-grid broad phase.
 *
 * A browser version of the approach in
 * https://github.com/MiniPandiez/Sandbox-Entity-Mechanics-Prototype (C++17):
 * the grid finds exactly the overlapping pairs that a brute-force check finds,
 * while testing far fewer pairs, and contacts are resolved with impulses.
 */

import { mulberry32 } from "./finance.js";

/** Seeded world of circular entities, stored as typed arrays for speed. */
export class World {
  /**
   * @param {{width: number, height: number, count: number, seed?: number,
   *          minRadius?: number, maxRadius?: number, maxSpeed?: number, restitution?: number}} options
   */
  constructor({ width, height, count, seed = 12648430, minRadius = 3, maxRadius = 6, maxSpeed = 60, restitution = 0.75 }) {
    if (!(width > 0) || !(height > 0)) throw new RangeError("world size must be positive");
    if (!(count >= 0)) throw new RangeError("count must be non-negative");
    if (!(maxRadius >= minRadius) || !(minRadius > 0)) throw new RangeError("require 0 < minRadius <= maxRadius");

    Object.assign(this, { width, height, count, maxRadius, restitution });
    this.x = new Float64Array(count);
    this.y = new Float64Array(count);
    this.vx = new Float64Array(count);
    this.vy = new Float64Array(count);
    this.r = new Float64Array(count);
    this.inverseMass = new Float64Array(count);

    const random = mulberry32(seed);
    for (let i = 0; i < count; i++) {
      const r = minRadius + random() * (maxRadius - minRadius);
      const angle = random() * 2 * Math.PI;
      const speed = random() * maxSpeed;
      this.r[i] = r;
      this.inverseMass[i] = 1 / (r * r); // mass proportional to area
      this.x[i] = r + random() * (width - 2 * r);
      this.y[i] = r + random() * (height - 2 * r);
      this.vx[i] = Math.cos(angle) * speed;
      this.vy[i] = Math.sin(angle) * speed;
    }
  }

  /** Total momentum (for tests): [px, py]. */
  momentum() {
    let px = 0;
    let py = 0;
    for (let i = 0; i < this.count; i++) {
      px += this.vx[i] / this.inverseMass[i];
      py += this.vy[i] / this.inverseMass[i];
    }
    return [px, py];
  }

  /**
   * Advance by dt seconds: move, bounce off walls, then resolve contacts.
   * @returns {{pairs: Int32Array, checks: number}} the overlaps found this step
   */
  step(dt) {
    const { x, y, vx, vy, r, width, height } = this;
    for (let i = 0; i < this.count; i++) {
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      if (x[i] < r[i]) { x[i] = r[i]; vx[i] = Math.abs(vx[i]); }
      else if (x[i] > width - r[i]) { x[i] = width - r[i]; vx[i] = -Math.abs(vx[i]); }
      if (y[i] < r[i]) { y[i] = r[i]; vy[i] = Math.abs(vy[i]); }
      else if (y[i] > height - r[i]) { y[i] = height - r[i]; vy[i] = -Math.abs(vy[i]); }
    }
    const found = gridPairs(this);
    for (let k = 0; k < found.pairs.length; k += 2) resolveContact(this, found.pairs[k], found.pairs[k + 1]);
    return found;
  }
}

function overlaps(world, i, j) {
  const dx = world.x[j] - world.x[i];
  const dy = world.y[j] - world.y[i];
  const reach = world.r[i] + world.r[j];
  return dx * dx + dy * dy < reach * reach;
}

/**
 * Check every pair: n(n-1)/2 tests.
 * @returns {{pairs: Int32Array, checks: number}} pairs as flat [i0, j0, i1, j1, ...] with i < j
 */
export function bruteForcePairs(world) {
  const pairs = [];
  let checks = 0;
  for (let i = 0; i < world.count; i++) {
    for (let j = i + 1; j < world.count; j++) {
      checks++;
      if (overlaps(world, i, j)) pairs.push(i, j);
    }
  }
  return { pairs: Int32Array.from(pairs), checks };
}

/**
 * Uniform-grid broad phase. Cells are as wide as the largest diameter, so any
 * overlapping pair lies in the same or a neighbouring cell. Entities outside
 * the world are clamped into the edge cells, so none are missed.
 * @returns {{pairs: Int32Array, checks: number}} same format as bruteForcePairs
 */
export function gridPairs(world) {
  const { count, x, y, width, height } = world;
  const cell = 2 * world.maxRadius;
  const columns = Math.max(1, Math.ceil(width / cell));
  const rows = Math.max(1, Math.ceil(height / cell));
  const clamp = (v, hi) => (v < 0 ? 0 : v > hi ? hi : v);

  // Counting sort of entities by cell: start[c]..start[c+1] indexes `order`.
  const cellOf = new Int32Array(count);
  const start = new Int32Array(columns * rows + 1);
  for (let i = 0; i < count; i++) {
    const c = clamp(Math.floor(y[i] / cell), rows - 1) * columns + clamp(Math.floor(x[i] / cell), columns - 1);
    cellOf[i] = c;
    start[c + 1]++;
  }
  for (let c = 0; c < columns * rows; c++) start[c + 1] += start[c];
  const fill = start.slice(0, -1);
  const order = new Int32Array(count);
  for (let i = 0; i < count; i++) order[fill[cellOf[i]]++] = i;

  const pairs = [];
  let checks = 0;
  for (let i = 0; i < count; i++) {
    const cx = cellOf[i] % columns;
    const cy = (cellOf[i] - cx) / columns;
    for (let ny = Math.max(0, cy - 1); ny <= Math.min(rows - 1, cy + 1); ny++) {
      for (let nx = Math.max(0, cx - 1); nx <= Math.min(columns - 1, cx + 1); nx++) {
        const c = ny * columns + nx;
        for (let k = start[c]; k < start[c + 1]; k++) {
          const j = order[k];
          if (j <= i) continue; // each pair once, as (i, j) with i < j
          checks++;
          if (overlaps(world, i, j)) pairs.push(i, j);
        }
      }
    }
  }
  return { pairs: Int32Array.from(pairs), checks };
}

/** Separate two overlapping entities and apply an impulse along the contact normal. */
export function resolveContact(world, i, j) {
  const { x, y, vx, vy, r, inverseMass } = world;
  let dx = x[j] - x[i];
  let dy = y[j] - y[i];
  let distance = Math.hypot(dx, dy);
  if (distance === 0) { dx = 1; dy = 0; distance = 1; } // identical centres: pick any normal
  const nx = dx / distance;
  const ny = dy / distance;
  const totalInverse = inverseMass[i] + inverseMass[j];

  // Push apart in proportion to inverse mass so heavier entities move less.
  const overlap = r[i] + r[j] - distance;
  if (overlap > 0) {
    x[i] -= nx * overlap * (inverseMass[i] / totalInverse);
    y[i] -= ny * overlap * (inverseMass[i] / totalInverse);
    x[j] += nx * overlap * (inverseMass[j] / totalInverse);
    y[j] += ny * overlap * (inverseMass[j] / totalInverse);
  }

  const approach = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;
  if (approach >= 0) return; // already separating
  const impulse = (-(1 + world.restitution) * approach) / totalInverse;
  vx[i] -= impulse * inverseMass[i] * nx;
  vy[i] -= impulse * inverseMass[i] * ny;
  vx[j] += impulse * inverseMass[j] * nx;
  vy[j] += impulse * inverseMass[j] * ny;
}
