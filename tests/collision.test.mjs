import assert from "node:assert/strict";
import { test } from "node:test";
import { bruteForcePairs, gridPairs, resolveContact, World } from "../assets/js/lib/collision.js";

const asSet = ({ pairs }) => {
  const keys = new Set();
  for (let k = 0; k < pairs.length; k += 2) keys.add(`${pairs[k]}-${pairs[k + 1]}`);
  return keys;
};

test("same seed gives the same world, a different seed differs", () => {
  const a = new World({ width: 400, height: 300, count: 50, seed: 1 });
  const b = new World({ width: 400, height: 300, count: 50, seed: 1 });
  const c = new World({ width: 400, height: 300, count: 50, seed: 2 });
  for (let i = 0; i < 30; i++) { a.step(1 / 60); b.step(1 / 60); }
  assert.deepEqual(a.x, b.x);
  assert.notDeepEqual(new World({ width: 400, height: 300, count: 50, seed: 1 }).x, c.x);
});

test("the grid finds exactly the pairs brute force finds, with fewer checks", () => {
  for (const seed of [1, 2, 3]) {
    const world = new World({ width: 300, height: 200, count: 400, seed });
    // Put a few entities outside the world: they must still be found.
    world.x[0] = -20; world.y[0] = -20; world.x[1] = -18; world.y[1] = -20;
    world.x[2] = 330; world.y[2] = 250;
    const grid = gridPairs(world);
    const brute = bruteForcePairs(world);
    assert.deepEqual(asSet(grid), asSet(brute));
    assert.ok(asSet(brute).has("0-1"));
    assert.ok(grid.checks < brute.checks / 5);
  }
});

test("entities stay inside the world and finite", () => {
  const world = new World({ width: 200, height: 120, count: 150, seed: 9 });
  for (let i = 0; i < 300; i++) world.step(1 / 60);
  for (let i = 0; i < world.count; i++) {
    assert.ok(Number.isFinite(world.x[i]) && Number.isFinite(world.vx[i]));
    assert.ok(world.x[i] >= world.r[i] - 1e-9 && world.x[i] <= world.width - world.r[i] + 1e-9);
    assert.ok(world.y[i] >= world.r[i] - 1e-9 && world.y[i] <= world.height - world.r[i] + 1e-9);
  }
});

test("a head-on collision conserves momentum and applies restitution", () => {
  const world = new World({ width: 100, height: 100, count: 2, seed: 1, minRadius: 5, maxRadius: 5 });
  world.x.set([40, 49]); world.y.set([50, 50]);
  world.vx.set([10, -10]); world.vy.set([0, 0]);
  const before = world.momentum();
  resolveContact(world, 0, 1);
  const after = world.momentum();
  assert.ok(Math.abs(after[0] - before[0]) < 1e-9 && Math.abs(after[1] - before[1]) < 1e-9);
  // Equal masses, restitution 0.75: closing speed 20 becomes separating speed 15.
  assert.ok(Math.abs((world.vx[1] - world.vx[0]) - 15) < 1e-9);
  // And they no longer overlap.
  assert.ok(world.x[1] - world.x[0] >= 10 - 1e-9);
});

test("invalid worlds are rejected", () => {
  assert.throws(() => new World({ width: 0, height: 10, count: 1 }), RangeError);
  assert.throws(() => new World({ width: 10, height: 10, count: 1, minRadius: 5, maxRadius: 2 }), RangeError);
});
