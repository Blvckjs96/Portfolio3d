import assert from "node:assert/strict";
import { test } from "node:test";
import { START, TOP, drop, quality } from "../src/scene/shared.js";

const cap = (q) => [q.dpr].flat().at(-1); // the most canvas pixels per CSS pixel

test("quality: the top step keeps everything", () => {
  assert.deepEqual(quality(TOP), { lean: false, dpr: [1, 1.5], samples: 4, mirror: true });
});

test("quality: every step down gives something up and nothing comes back", () => {
  for (let t = TOP; t > 0; t--) {
    const a = quality(t), b = quality(t - 1);
    assert.notDeepEqual(a, b, `step ${t - 1} is the same as step ${t}`);
    assert.ok(cap(b) <= cap(a) && b.samples <= a.samples, `step ${t - 1} draws more than step ${t}`);
    assert.ok(a.mirror || !b.mirror, `the mirror comes back at step ${t - 1}`);
    assert.ok(b.lean || !a.lean, `the page glass comes back at step ${t - 1}`);
  }
  assert.equal(cap(quality(0)), 0.75);
});

const run = (readings) => readings.reduce((all, fps) => [...all, drop(all.at(-1), fps)], [START]).slice(1).map((s) => s.tier);

test("quality: a slow picture gives up one step, a very slow one two, and it stops at the bottom", () => {
  assert.deepEqual(run([45]), [TOP - 1]);
  assert.deepEqual(run([22]), [TOP - 2]);
  assert.deepEqual(run([25, 34, 44, 50]), [2, 1, 0, 0]);
});

test("quality: a picture held at 30 a second by the device, not by the scene, keeps most of what it has", () => {
  assert.deepEqual(run([32, 32, 32, 32, 31]), [3, 2, 2, 2, 2]); // two steps bought nothing: the rest would buy nothing either
  assert.deepEqual(run([45, 46, 52]), [3, 2, 1]); // one step without a gain (a screen with one pixel per CSS pixel already) does not end it
});
