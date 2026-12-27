import test from "node:test";
import assert from "node:assert/strict";
import { ride } from "../src/scene/shared.js";

// his hips follow a target that bobs a few centimetres with every step
const walk = (dt, frames = 150) => {
  let x = 0, v = 0, worst = 0;
  for (let f = 0; f < frames; f++) { const want = 0.03 * Math.sin(f * dt * 12); [x, v] = ride(x, v, want, dt); worst = Math.max(worst, Math.abs(x - want)); }
  return worst;
};

test("the hip spring stays with its target at any frame rate, down to 10 frames a second", () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.05, 0.08, 0.095, 0.1]) assert.ok(walk(dt) < 0.08, `frame time ${dt}: ${walk(dt)} m away`);
});

test("at 30 frames a second and faster it moves exactly as it did with two half steps", () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30]) {
    let x = 0.2, v = -0.4; for (let n = 0; n < 2; n++) { v += (324 * (0.05 - x) - 36 * v) * (dt / 2); x += v * (dt / 2); }
    assert.deepEqual(ride(0.2, -0.4, 0.05, dt), [x, v]);
  }
});
